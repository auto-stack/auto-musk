// Upstream TS behavioral probe for PLAN-152 (`@deepseek-ai/dsh-util-ripgrep`).
import { PassThrough, Readable } from 'node:stream'
import { readRipgrepLines, resolveRgPath, spawnRipgrep } from '@deepseek-ai/dsh-util-ripgrep'
import type { SubprocessHandle, SubprocessOutcome, SubprocessSpawnSpec } from '@deepseek-ai/dsh-subprocess'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function makeHandle(
  stdout: Readable | undefined,
  done: Promise<SubprocessOutcome> = Promise.resolve({ exitCode: 0, signal: null }),
  extraWait?: () => Promise<boolean>,
) {
  let terminateCount = 0
  let waitCount = 0
  const h: SubprocessHandle & { terminateCount: () => number; waitCount: () => number } = {
    stdout,
    stdin: undefined,
    stderr: undefined,
    control: undefined,
    collected: {},
    done,
    terminate() { terminateCount += 1 },
    async waitForExit() {
      waitCount += 1
      return extraWait ? extraWait() : true
    },
    terminateCount: () => terminateCount,
    waitCount: () => waitCount,
  }
  return h
}

async function case1(): Promise<void> {
  const cid = 'case_1_resolve_and_spawn'
  const p1 = resolveRgPath()
  const p2 = resolveRgPath()
  const resolved = await p1
  let captured: SubprocessSpawnSpec | undefined
  const child = makeHandle(undefined)
  const origArgv = ['--files', '--hidden']
  const spec: SubprocessSpawnSpec = {
    argv: origArgv,
    cwd: '/workspace',
    graceMs: 5,
    stdio: { stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' },
  }
  const spawned = await spawnRipgrep({
    spawn(s) { captured = s; return child },
  }, spec)
  emit(cid, 1, 'memo_and_spawn_argv', {
    samePromise: p1 === p2,
    resolvedNonEmpty: resolved.length > 0,
    sameChild: spawned === child,
    argv0MatchesResolved: captured?.argv[0] === resolved,
    argv1: captured?.argv[1],
    trailingArgs: captured?.argv.slice(2),
    origArgvLen: origArgv.length,
    cwd: captured?.cwd,
    graceMs: captured?.graceMs,
  })

  let spawnErr = ''
  try {
    await spawnRipgrep({
      spawn() { throw new Error('cannot spawn') },
    }, { argv: [], cwd: '/', graceMs: 1, stdio: { stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' } })
  } catch (e) {
    spawnErr = (e as Error).message
  }
  emit(cid, 2, 'sync_spawn_failure', { spawnErr })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_streaming_and_early_stop'
  const bytes = Buffer.from('雪\0two\0tail')
  const h1 = makeHandle(Readable.from([bytes.subarray(0, 1), bytes.subarray(1, 4), bytes.subarray(4)]))
  const lines1: string[] = []
  const r1 = await readRipgrepLines(h1, '\0', (line) => { lines1.push(line); return true })

  const hEmpty = makeHandle(Readable.from([]))
  let emptyCalls = 0
  const rEmpty = await readRipgrepLines(hEmpty, '\n', () => { emptyCalls += 1; return true })

  emit(cid, 1, 'utf8_nul_and_empty', {
    lines: lines1,
    stopped: r1.stopped,
    exitCode: r1.outcome.exitCode,
    termCount: h1.terminateCount(),
    waitCount: h1.waitCount(),
    emptyStopped: rEmpty.stopped,
    emptyCalls,
  })

  const h2 = makeHandle(Readable.from(['one\ntwo\n', 'three\n']))
  const seen2: string[] = []
  const r2 = await readRipgrepLines(h2, '\n', (line) => { seen2.push(line); return false })

  const h3 = makeHandle(Readable.from(['last']))
  const seen3: string[] = []
  const r3 = await readRipgrepLines(h3, '\n', (line) => { seen3.push(line); return false })

  emit(cid, 2, 'early_stop_and_final_stop', {
    seen2,
    stopped2: r2.stopped,
    term2: h2.terminateCount(),
    seen3,
    stopped3: r3.stopped,
    term3: h3.terminateCount(),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_error_cleanup_and_quiescence'
  const hNoOut = makeHandle(undefined, Promise.reject(new Error('launch failure')))
  let noOutErr = ''
  try {
    await readRipgrepLines(hNoOut, '\n', () => true)
  } catch (e) {
    noOutErr = (e as Error).message
  }

  const hCbFail = makeHandle(Readable.from(['line\n']))
  let cbErr = ''
  try {
    await readRipgrepLines(hCbFail, '\n', () => { throw new Error('consumer failed') })
  } catch (e) {
    cbErr = (e as Error).message
  }

  emit(cid, 1, 'missing_stdout_and_cb_failure', {
    noOutErr,
    noOutTerm: hNoOut.terminateCount(),
    noOutWait: hNoOut.waitCount(),
    cbErr,
    cbTerm: hCbFail.terminateCount(),
    cbWait: hCbFail.waitCount(),
  })

  const openOut = new PassThrough()
  const hProv = makeHandle(openOut, Promise.reject(new Error('provider failed')))
  let provErr = ''
  try {
    await readRipgrepLines(hProv, '\n', () => true)
  } catch (e) {
    provErr = (e as Error).message
  }

  let release!: () => void
  const gate = new Promise<void>((r) => { release = r })
  let enteredResolve!: () => void
  const entered = new Promise<void>((r) => { enteredResolve = r })
  const hWait = makeHandle(Readable.from(['line\n']), Promise.resolve({ exitCode: 0, signal: null }), async () => {
    enteredResolve()
    await gate
    return true
  })
  let settled = false
  const pWait = readRipgrepLines(hWait, '\n', () => true).then((v) => { settled = true; return v })
  await entered
  const settledBefore = settled
  release()
  await pWait
  const settledAfter = settled

  emit(cid, 2, 'provider_failure_and_quiescence', {
    provErr,
    openOutDestroyed: openOut.destroyed,
    provTerm: hProv.terminateCount(),
    settledBefore,
    settledAfter,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  console.log('ALL_SPEC_PASS|3')
}

main().catch((err) => { console.error(err); process.exit(1) })
