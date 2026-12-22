import { Context } from '@deepseek-ai/cordis'
import ShellExecutor, { DSH_ENV_PREFIX, parseExitStatus } from '@deepseek-ai/dsh-shell'
import type { ShellExecRequest, ShellExecSpec, ShellExecution, ShellProcessRead } from '@deepseek-ai/dsh-shell'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

async function settle(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

const silentReader = { readFrom: (fromByte: number) => ({ text: '', nextOffset: fromByte, lossy: false }) }

class StubExecutor extends ShellExecutor {
  resolve(request: ShellExecRequest): ShellExecSpec {
    return {
      command: request.command,
      workdir: request.workdir ?? '/stub',
      timeoutMs: request.timeoutMs ?? 1000,
      onExpiry: request.onExpiry ?? 'kill',
      stdoutMaxBytes: request.stdoutMaxBytes ?? 64000,
      sandboxPolicy: request.sandboxPolicy,
    }
  }

  async execute(spec: ShellExecSpec): Promise<ShellExecution> {
    const proc: ShellExecution = {
      status: 'running',
      exitCode: null,
      signal: null,
      done: Promise.resolve(),
      readOutput: (): ShellProcessRead => ({ delta: '', lossy: false }),
      observed: { stdout: silentReader, stderr: silentReader },
      kill: (): boolean => {
        if (proc.status !== 'running') return false
        proc.status = 'killed'
        return true
      },
      result: () => Promise.resolve({
        exitCode: 0,
        signal: null,
        timedOut: false,
        aborted: false,
        timeoutMs: spec.timeoutMs,
        stdout: { text: 'ok', truncated: false },
        stderr: { text: '', truncated: false },
      }),
    }
    return proc
  }
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_parse_exit_codes'
  trace(c, 1, 'clean_and_missing_leading_newline', {
    prefix: DSH_ENV_PREFIX,
    clean: parseExitStatus('hi\n\n'),
    empty: parseExitStatus(''),
    noNewlineExit: parseExitStatus('[exit code: 5]'),
    noNewlineSig: parseExitStatus('[killed by signal: SIGKILL]'),
  })
  trace(c, 2, 'nonzero_exit_and_timeout_body', {
    exit3: parseExitStatus('oops\n[exit code: 3]'),
    exit0: parseExitStatus('done\n[exit code: 0]'),
    timeoutKept: parseExitStatus('slow\n[timed out after 100ms]\n[exit code: 143]'),
  })
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_parse_signal_precedence'
  trace(c, 1, 'signal_kills', {
    sigkill: parseExitStatus('gone\n[killed by signal: SIGKILL]'),
    sigterm: parseExitStatus('stop\n[killed by signal: SIGTERM]'),
    multiMarker: parseExitStatus('line\n[exit code: 9]\n[killed by signal: SIGINT]'),
  })
  trace(c, 2, 'malformed_markers_stay_body', {
    emptySig: parseExitStatus('x\n[killed by signal: ]'),
    nonDigitExit: parseExitStatus('x\n[exit code: abc]'),
    trailingText: parseExitStatus('x\n[exit code: 2] trailing'),
    bracketInSig: parseExitStatus('x\n[killed by signal: SIG[1]]'),
  })
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_executor_mount_and_resolve'
  const ctx = new Context()
  const fiber = await ctx.plugin(StubExecutor)
  await settle()
  const spec = ctx.shell.resolve({ command: 'echo hi' })
  trace(c, 1, 'mounts_and_resolves_defaults', {
    command: spec.command,
    workdir: spec.workdir,
    timeoutMs: spec.timeoutMs,
    onExpiry: spec.onExpiry,
    stdoutMaxBytes: spec.stdoutMaxBytes,
    sandboxModeIsUndefined: ctx.shell.sandboxMode === undefined,
  })
  const proc = await ctx.shell.execute(spec)
  const res = await proc.result()
  const kill1 = proc.kill()
  const kill2 = proc.kill()
  await proc.done
  trace(c, 2, 'executes_and_kills_idempotently', {
    exitCode: res.exitCode,
    stdoutText: res.stdout.text,
    kill1,
    kill2,
    statusAfterKill: proc.status,
  })
  await fiber.dispose()
  await settle()
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_duplicate_and_dispose'
  const ctx = new Context()
  const fiber = await ctx.plugin(StubExecutor)
  await settle()
  trace(c, 1, 'mounted_before_dup', {
    mountedBefore: ctx.get('shell') !== undefined,
    sandboxModeIsUndefined: ctx.shell.sandboxMode === undefined,
  })
  class SecondExecutor extends StubExecutor {}
  let dupThrew = false
  let dupMentionsShell = false
  try {
    await ctx.plugin(SecondExecutor)
  } catch (e: unknown) {
    dupThrew = true
    dupMentionsShell = String(e).includes('service "shell" has been registered')
  }
  await fiber.dispose()
  await settle()
  trace(c, 2, 'rejects_duplicate_and_unmounts', {
    dupThrew,
    dupMentionsShell,
    mountedAfter: ctx.get('shell') !== undefined,
  })
  console.log(`CASE_PASS|${c}`)
}

await case1()
await case2()
await case3()
await case4()
console.log('ALL_SPEC_PASS|4')
