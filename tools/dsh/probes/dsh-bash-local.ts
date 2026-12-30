// Behavioral trace probe for PLAN-183 (`@deepseek-ai/dsh-bash-local`).
import { Context } from '@deepseek-ai/cordis'
import LocalBashExecutor, {
  ENV_OVERRIDES,
  assertServiceableBashConfig,
} from '@deepseek-ai/dsh-bash-local'
import { ShellExecutor } from '@deepseek-ai/dsh-shell'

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

function makeConfig(cwd: string | undefined, timeoutMs: number, maxTimeoutMs: number, maxOutputBytes: number, maxSpillBytes: number, graceMs: number) {
  return {
    cwd: makeVol(cwd),
    timeoutMs: makeVol(timeoutMs),
    maxTimeoutMs: makeVol(maxTimeoutMs),
    maxOutputBytes: makeVol(maxOutputBytes),
    maxSpillBytes: makeVol(maxSpillBytes),
    graceMs: makeVol(graceMs),
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_config_validation_and_resolve'
  const badGrace = captureErr(() => assertServiceableBashConfig(makeConfig(undefined, 1000, 2000, 1000, 1000, 2_147_483_648)))
  const badZero = captureErr(() => assertServiceableBashConfig(makeConfig(undefined, 0, 2000, 1000, 1000, 200)))
  const badNan = captureErr(() => assertServiceableBashConfig(makeConfig(undefined, Number.NaN, 2000, 1000, 1000, 200)))
  emit(cid, 1, cid, {
    envOverrides: ENV_OVERRIDES,
    badGrace,
    badZero,
    badNan,
  })

  const ctx = new Context()
  const cfg = makeConfig('/ws', 1000, 2000, 4096, 65536, 200)
  const bash = new LocalBashExecutor(ctx, cfg)
  const spec = bash.resolve({ command: 'echo hi', timeoutMs: 99999, stdin: 'in', env: { NO_COLOR: '0', FOO: '1' }, dshEnv: { FOO: '2' } })
  const badStdout = captureErr(() => bash.resolve({ command: 'true', stdoutMaxBytes: -1 }))
  emit(cid, 2, cid, {
    inheritsShell: bash instanceof ShellExecutor,
    inheritsSelf: bash instanceof LocalBashExecutor,
    workdir: spec.workdir,
    timeoutMs: spec.timeoutMs,
    onExpiry: spec.onExpiry,
    stdoutMaxBytes: spec.stdoutMaxBytes,
    badStdout,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_execute_spawn_merge_and_kill'
  let lastSpec: Record<string, unknown> | undefined
  let terminated = 0
  let resolveDone: (v: { exitCode: number | null; signal: NodeJS.Signals | null }) => void = () => {}
  const outReader = makeReader([{ text: 'out1', lossy: false, spillPath: '/tmp/o' }])
  const errReader = makeReader([{ text: 'err1', lossy: true }])
  const ctx = new Context()
  ;(ctx as unknown as { reflect: { provide: (k: string, v: unknown) => void } }).reflect.provide('subprocess', {
    spawn(sp: Record<string, unknown>) {
      lastSpec = sp
      return {
        collected: { stdout: outReader, stderr: errReader },
        done: new Promise((resolve) => { resolveDone = resolve }),
        terminate() { terminated += 1 },
      }
    },
  })
  const bash = new LocalBashExecutor(ctx, makeConfig('/ws', 5000, 10000, 4096, 65536, 200))
  const spec = bash.resolve({ command: 'echo ok', env: { NO_COLOR: '0', A: '1' }, dshEnv: { A: '2' }, onExpiry: 'none' })
  const proc = await bash.execute(spec)
  const firstRead = proc.readOutput()
  const killedFirst = proc.kill()
  const killedSecond = proc.kill()
  resolveDone({ exitCode: null, signal: 'SIGTERM' })
  await proc.done
  const res = await proc.result()
  emit(cid, 1, cid, {
    argv: lastSpec?.argv,
    env: lastSpec?.env,
    graceMs: lastSpec?.graceMs,
    delta: firstRead.delta,
    lossy: firstRead.lossy,
    stdoutSpillPath: firstRead.stdoutSpillPath ?? null,
    killedFirst,
    killedSecond,
    terminated,
  })
  emit(cid, 2, cid, {
    status: proc.status,
    exitCode: res.exitCode,
    signal: res.signal,
    timedOut: res.timedOut,
    aborted: res.aborted,
    stdoutText: res.stdout.text,
    stderrTruncated: res.stderr.truncated,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_provider_failure_and_abort'
  const ctx = new Context()
  ;(ctx as unknown as { reflect: { provide: (k: string, v: unknown) => void } }).reflect.provide('subprocess', {
    spawn() {
      throw new Error('boom-spawn')
    },
  })
  const bash = new LocalBashExecutor(ctx, makeConfig('/ws', 5000, 10000, 4096, 65536, 200))
  const proc = await bash.execute(bash.resolve({ command: 'bad', onExpiry: 'none' }))
  await proc.done
  const obs = proc.observed.stderr.readFrom(0)
  const r1 = proc.readOutput()
  const r2 = proc.readOutput()
  let rejMsg = ''
  try {
    await proc.result()
  } catch (e) {
    rejMsg = e instanceof Error ? e.message : String(e)
  }
  emit(cid, 1, cid, {
    status: proc.status,
    obsText: obs.text,
    obsNextOffset: obs.nextOffset,
    r1Delta: r1.delta,
    r2Delta: r2.delta,
    rejMsg,
  })

  const ctx2 = new Context()
  let settle2: (v: { exitCode: number | null; signal: NodeJS.Signals | null }) => void = () => {}
  ;(ctx2 as unknown as { reflect: { provide: (k: string, v: unknown) => void } }).reflect.provide('subprocess', {
    spawn() {
      return {
        collected: { stdout: makeReader([]), stderr: makeReader([]) },
        done: new Promise((resolve) => { settle2 = resolve }),
        terminate() {},
      }
    },
  })
  const bash2 = new LocalBashExecutor(ctx2, makeConfig('/ws', 5000, 10000, 4096, 65536, 200))
  const ac = new AbortController()
  const ex = await bash2.execute(bash2.resolve({ command: 'sleep 30', onExpiry: 'none', signal: ac.signal }))
  ac.abort()
  settle2({ exitCode: null, signal: 'SIGTERM' })
  await ex.done
  const res2 = await ex.result()
  emit(cid, 2, cid, {
    status: ex.status,
    timedOut: res2.timedOut,
    aborted: res2.aborted,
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
