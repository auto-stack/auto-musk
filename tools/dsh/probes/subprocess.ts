import { Context } from '@deepseek-ai/cordis'
import { HarnessError } from '@deepseek-ai/dsh-error'
import {
  DSH_ENV_PREFIX,
  SENSITIVE_ENV_PATTERN,
  SUBPROCESS_ERROR_CODES,
  SubprocessError,
  SubprocessExecutableNotFoundError,
  SubprocessRuntime,
  scrubbedParentEnv,
  subprocessSpawnFailure,
} from '@deepseek-ai/dsh-subprocess'
import {
  SUBPROCESS_CONTROL_ENV,
  SUBPROCESS_CONTROL_FD,
  openInheritedControlChannel,
} from '@deepseek-ai/dsh-subprocess/control'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

async function settle(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

function captureErr(fn: () => unknown): { name: string; msg: string } {
  try {
    fn()
    return { name: 'NONE', msg: '' }
  } catch (e: unknown) {
    const err = e as { name?: unknown; message?: unknown }
    return { name: String(err?.name ?? 'Error'), msg: String(err?.message ?? String(e)) }
  }
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_error_codes_and_classes'
  const cause = new Error('low level')
  const err = new SubprocessError('runner failed', 'SUBPROCESS_RUNNER_FAILED', { cause })
  const nf = new SubprocessExecutableNotFoundError('not on PATH')
  trace(c, 1, 'error_classes_and_codes', {
    prefix: DSH_ENV_PREFIX,
    codes: [...SUBPROCESS_ERROR_CODES],
    errIsHarness: err instanceof HarnessError,
    errName: err.name,
    errCode: err.code,
    errCauseSame: err.cause === cause,
    nfIsSubprocess: nf instanceof SubprocessError,
    nfIsHarness: nf instanceof HarnessError,
    nfName: nf.name,
    nfCode: nf.code,
  })

  const enoent = Object.assign(new Error('spawn pwsh ENOENT'), { code: 'ENOENT' })
  const c1 = subprocessSpawnFailure(enoent, 'pwsh') as SubprocessError
  const eacces = Object.assign(new Error('spawn bash EACCES'), { code: 'EACCES' })
  const c2 = subprocessSpawnFailure(eacces, 'bash') as SubprocessError
  const internal = new Error('dropped collect stream')
  const numeric = Object.assign(new Error('exit'), { code: 1 })
  const coded = new HarnessError('sandbox unavailable', 'SANDBOX_UNAVAILABLE')
  trace(c, 2, 'spawn_failure_classification', {
    enoentName: c1.name,
    enoentCode: c1.code,
    enoentMsg: c1.message,
    enoentCauseSame: c1.cause === enoent,
    eaccesCode: c2.code,
    eaccesMsg: c2.message,
    internalSame: subprocessSpawnFailure(internal, 'bash') === internal,
    numericSame: subprocessSpawnFailure(numeric, 'bash') === numeric,
    rawSame: subprocessSpawnFailure('raw', 'bash') === 'raw',
    codedSame: subprocessSpawnFailure(coded, 'bash') === coded,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_sensitive_env_and_scrub'
  const sampleNames = ['PATH', 'HOME', 'DSH_SESSION', 'dsh_lower', 'MY_KEY', 'db_password', 'API_SECRET', 'auth_token', 'PLAIN_VAR']
  trace(c, 1, 'sensitive_pattern_and_prefix', {
    sensitiveMatches: sampleNames.map(n => SENSITIVE_ENV_PATTERN.test(n)),
    prefix: DSH_ENV_PREFIX,
  })

  const saved = { ...process.env }
  for (const k of Object.keys(process.env)) {
    delete process.env[k]
  }
  process.env.PATH = '/usr/bin'
  process.env.DSH_PROBE = 'stale'
  process.env.dsh_probe_lower = 'stale2'
  process.env.SCRUB_TOKEN = 'secret'
  process.env.SCRUB_PASSWORD = 'secret'
  process.env.SCRUB_KEY = 'secret'
  process.env.SCRUB_SECRET = 'secret'
  process.env.SCRUB_PLAIN = 'visible'
  try {
    const env = scrubbedParentEnv()
    trace(c, 2, 'scrubbed_parent_env', {
      keys: Object.keys(env).sort(),
      path: env.PATH ?? '',
      plain: env.SCRUB_PLAIN ?? '',
    })
  } finally {
    for (const k of Object.keys(process.env)) delete process.env[k]
    Object.assign(process.env, saved)
  }
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_control_channel_marker'
  const saved = process.env[SUBPROCESS_CONTROL_ENV]
  try {
    delete process.env[SUBPROCESS_CONTROL_ENV]
    const absentErr = captureErr(() => openInheritedControlChannel())
    process.env[SUBPROCESS_CONTROL_ENV] = 'invalid'
    const invalidErr = captureErr(() => openInheritedControlChannel())
    const afterInvalidDefined = process.env[SUBPROCESS_CONTROL_ENV] !== undefined
    trace(c, 1, 'rejects_missing_or_invalid_marker', {
      fd: SUBPROCESS_CONTROL_FD,
      envName: SUBPROCESS_CONTROL_ENV,
      absentErr,
      invalidErr,
      afterInvalidDefined,
    })

    // Note: in TS, calling openInheritedControlChannel with 'pipe' and no real fd 7 throws EBADF/ERR_INVALID_ARG;
    // verify the marker IS consumed unconditionally before attempting fd open.
    process.env[SUBPROCESS_CONTROL_ENV] = 'pipe'
    const pipeErr = captureErr(() => openInheritedControlChannel())
    const afterPipeDefined = process.env[SUBPROCESS_CONTROL_ENV] !== undefined
    const secondErr = captureErr(() => openInheritedControlChannel())
    trace(c, 2, 'consumes_pipe_marker_once', {
      pipeThrew: pipeErr.name !== 'NONE',
      afterPipeDefined,
      secondErr,
    })
  } finally {
    if (saved === undefined) delete process.env[SUBPROCESS_CONTROL_ENV]
    else process.env[SUBPROCESS_CONTROL_ENV] = saved
  }
  console.log(`CASE_PASS|${c}`)
}

class StubSubprocess extends SubprocessRuntime {
  async resolveExecutable(command: string): Promise<string> { return `/bin/${command}` }
  async terminalEnvironment() { return { platform: 'posix' as const } }
  spawn() {
    return {
      control: undefined,
      stdin: undefined,
      stdout: undefined,
      stderr: undefined,
      collected: {},
      done: Promise.resolve({ exitCode: 0, signal: null }),
      terminate: () => {},
      waitForExit: () => Promise.resolve(true),
    }
  }
  async spawnTerminal() {
    throw new Error('unused')
  }
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_service_registration_and_dup'
  const ctx = new Context()
  const fiber = await ctx.plugin(StubSubprocess)
  await settle()
  const mountedBefore = ctx.get('subprocess') !== undefined
  const res = await ctx.subprocess.resolveExecutable('git')
  trace(c, 1, 'mounts_as_ctx_subprocess', {
    mountedBefore,
    resolved: res,
  })

  class SecondSubprocess extends StubSubprocess {}
  let dupThrew = false
  let dupMentionsSubprocess = false
  try {
    await ctx.plugin(SecondSubprocess)
  } catch (e: unknown) {
    dupThrew = true
    dupMentionsSubprocess = String(e).includes('service "subprocess" has been registered')
  }
  await fiber.dispose()
  await settle()
  trace(c, 2, 'rejects_duplicate_and_disposes', {
    dupThrew,
    dupMentionsSubprocess,
    mountedAfter: ctx.get('subprocess') !== undefined,
  })
  console.log(`CASE_PASS|${c}`)
}

await case1()
await case2()
await case3()
await case4()
console.log('ALL_SPEC_PASS|4')
