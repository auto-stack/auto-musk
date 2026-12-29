// Behavioral trace probe for PLAN-166 (`@deepseek-ai/dsh-pwsh-local`).
import { Context } from '@deepseek-ai/cordis'
import PwshLocalExecutor, {
  ENCODING_PREAMBLE,
  ENV_OVERRIDES,
  assertServiceablePwshConfig,
  candidatePwshPaths,
  resolvePwshPath,
} from '@deepseek-ai/dsh-pwsh-local'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function captureErr(fn: () => unknown): string | null {
  try {
    fn()
    return null
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

function makeVol<T>(v: T) {
  let cur = v
  return {
    get: () => cur,
    set: (n: T) => { cur = n },
  }
}

function makeReader(chunks: Array<{ text: string; lossy?: boolean; spillPath?: string }>) {
  return {
    readFrom(fromOffset: number) {
      const c = chunks[fromOffset] ?? { text: '', lossy: false }
      return {
        text: c.text,
        lossy: c.lossy ?? false,
        nextOffset: Math.min(chunks.length, fromOffset + 1),
        ...(c.spillPath === undefined ? {} : { spillPath: c.spillPath }),
      }
    },
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_resolution_and_config_validation'
  const cands = candidatePwshPaths({
    ProgramFiles: 'C:\\PF',
    SystemRoot: 'C:\\Win',
    PATH: ' "C:\\Apps\\Pwsh" ; ; C:\\Tools ',
  })
  const explicit = resolvePwshPath('D:\\custom\\pwsh.exe', {}, 'win32')
  const nonWin = resolvePwshPath(undefined, {}, 'linux')

  const badGrace = captureErr(() => assertServiceablePwshConfig({
    cwd: makeVol(undefined),
    timeoutMs: makeVol(1000),
    maxTimeoutMs: makeVol(2000),
    maxOutputBytes: makeVol(1000),
    maxSpillBytes: makeVol(1000),
    graceMs: makeVol(2147483648),
    pwshPath: makeVol(undefined),
  }))
  const badTimeout = captureErr(() => assertServiceablePwshConfig({
    cwd: makeVol(undefined),
    timeoutMs: makeVol(0),
    maxTimeoutMs: makeVol(2000),
    maxOutputBytes: makeVol(1000),
    maxSpillBytes: makeVol(1000),
    graceMs: makeVol(1000),
    pwshPath: makeVol(undefined),
  }))

  emit(cid, 1, 'resolve_candidates_and_env', {
    envOverrides: ENV_OVERRIDES,
    preambleLen: ENCODING_PREAMBLE.length,
    cands,
    explicit,
    nonWin,
  })
  emit(cid, 2, 'config_validation', {
    defaultTimeout: PwshLocalExecutor.Config({}).timeoutMs.get(),
    defaultMaxTimeout: PwshLocalExecutor.Config({}).maxTimeoutMs.get(),
    defaultGrace: PwshLocalExecutor.Config({}).graceMs.get(),
    badGraceOk: badGrace !== null && badGrace.includes('no greater than 2147483647'),
    badTimeoutOk: badTimeout !== null && badTimeout.includes('positive finite number'),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_spec_resolve_and_execute_ok'
  const seenSpawns: Array<Record<string, unknown>> = []
  const ctx = new Context()
  ctx.provide('subprocess', {
    spawn(spawnSpec: Record<string, unknown>) {
      seenSpawns.push(spawnSpec)
      return {
        collected: {
          stdout: makeReader([{ text: 'hello' }]),
          stderr: makeReader([{ text: 'warn\n', spillPath: '/tmp/err.log' }]),
        },
        done: Promise.resolve({ exitCode: 0, signal: null }),
        terminate: () => {},
      }
    },
  } as never)
  const cfgObj = {
    cwd: makeVol('/work'),
    timeoutMs: makeVol(5000),
    maxTimeoutMs: makeVol(10000),
    maxOutputBytes: makeVol(4096),
    maxSpillBytes: makeVol(65536),
    graceMs: makeVol(1500),
    pwshPath: makeVol('C:\\pwsh.exe'),
  }
  const exec = new PwshLocalExecutor(ctx, cfgObj)
  const pwshBefore = exec.pwshPath
  cfgObj.pwshPath.set('D:\\pwsh2.exe')
  const pwshAfter = exec.pwshPath

  const shSpec = exec.resolve({
    command: 'Write-Output hi',
    timeoutMs: 99999,
    env: { FOO: '1' },
    dshEnv: { BAR: '2' },
    sandboxPolicy: undefined,
  })
  const proc = await exec.execute(shSpec)
  const read1 = proc.readOutput()
  const res = await proc.result()

  emit(cid, 1, 'resolved_spec_and_spawn', {
    workdir: shSpec.workdir,
    timeoutMs: shSpec.timeoutMs,
    onExpiry: shSpec.onExpiry,
    stdoutMaxBytes: shSpec.stdoutMaxBytes,
    argv: seenSpawns[0]?.argv,
    envKeys: Object.keys((seenSpawns[0]?.env ?? {}) as Record<string, unknown>).sort(),
    pwshBefore,
    pwshAfter,
  })
  emit(cid, 2, 'output_and_result', {
    delta: read1.delta,
    stderrSpillPath: read1.stderrSpillPath ?? null,
    status: proc.status,
    exitCode: res.exitCode,
    timedOut: res.timedOut,
    aborted: res.aborted,
    stdoutText: res.stdout.text,
    stderrText: res.stderr.text,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_spawn_failure_and_kill'
  const ctx = new Context()
  ctx.provide('subprocess', {
    spawn() {
      throw new Error('boom-错误-é')
    },
  } as never)
  const cfgObj = {
    cwd: makeVol('/work'),
    timeoutMs: makeVol(5000),
    maxTimeoutMs: makeVol(10000),
    maxOutputBytes: makeVol(4096),
    maxSpillBytes: makeVol(65536),
    graceMs: makeVol(1500),
    pwshPath: makeVol('C:\\pwsh.exe'),
  }
  const exec = new PwshLocalExecutor(ctx, cfgObj)
  const pwshBefore = exec.pwshPath
  cfgObj.pwshPath.set('D:\\pwsh2.exe')
  const pwshAfter = exec.pwshPath

  const shSpec = exec.resolve({ command: 'fail', sandboxPolicy: undefined })
  const proc = await exec.execute(shSpec)
  await proc.done
  const read1 = proc.readOutput()
  const read2 = proc.readOutput()
  const obsErr = proc.observed.stderr.readFrom(0)
  const obsSlice = proc.observed.stderr.readFrom(59)
  const killAgain = proc.kill()
  let rejectedMsg: string | null = null
  try {
    await proc.result()
  } catch (err) {
    rejectedMsg = err instanceof Error ? err.message : String(err)
  }

  let syncPrepMsg: string | null = null
  try {
    await (exec as unknown as { executeArgv: (s: unknown, p: unknown) => Promise<unknown> }).executeArgv(
      shSpec,
      () => { throw new Error('sync-prep-err') },
    )
  } catch (err) {
    syncPrepMsg = err instanceof Error ? err.message : String(err)
  }

  const ac = new AbortController()
  const raceSpec = exec.resolve({ command: 'race', onExpiry: 'none', signal: ac.signal, sandboxPolicy: undefined })
  const racePromise = (exec as unknown as { executeArgv: (s: unknown, p: unknown) => Promise<unknown> }).executeArgv(
    raceSpec,
    () => new Promise(() => {}),
  )
  ac.abort(new Error('prep-aborted'))
  let racePrepMsg: string | null = null
  try {
    await racePromise
  } catch (err) {
    racePrepMsg = err instanceof Error ? err.message : String(err)
  }

  emit(cid, 1, 'sync_spawn_failure', {
    status: proc.status,
    delta1: read1.delta,
    delta2: read2.delta,
    obsText: obsErr.text,
    obsNext: obsErr.nextOffset,
    obsSliceText: obsSlice.text,
    obsSliceNext: obsSlice.nextOffset,
  })
  emit(cid, 2, 'kill_and_result_rejection', {
    killAgain,
    rejectedMsg,
    syncPrepMsg,
    racePrepMsg,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  console.log('ALL_SPEC_PASS|3')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
