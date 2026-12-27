import { Context } from '@deepseek-ai/cordis'
import { LocalJobRegistry, TASK_WAIT_TIMEOUT } from '@deepseek-ai/dsh-jobs-local'
import { OutputRing } from './rc/packages/jobs/jobs-local/src/ring.ts'
import { JobEventHub, JobLayer } from './rc/packages/jobs/jobs-local/src/events.ts'
import { startPump } from './rc/packages/jobs/jobs-local/src/pump.ts'
import { createScope, ScopedLayers } from '@deepseek-ai/dsh-scope'

function emitTrace(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ case: caseId, step, op, ...fields }))
}

function makeDeferred<T>() {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

function makeFakeAgent(id: string, ctx: Context) {
  const events: any[] = []
  return {
    id,
    ctx,
    session: {
      id,
      append(type: string, data: any) {
        events.push({ type, data })
        return { type, data, seq: events.length - 1 }
      },
      __events: events,
    },
  }
}

async function case1OutputRingUtf8AndTrim() {
  const c = 'case_1_output_ring_utf8_and_trim'
  const ring = new OutputRing()
  const okEmpty = ring.append('', undefined, 10)
  const ok1 = ring.append('abc', { channel: 'stdout' }, 10)
  const ok2 = ring.append('你好世界', { channel: 'stderr' }, 10) // 12 UTF-8 bytes -> evict 'abc', tail-trim '你好世界' to <= 10 bytes (9 bytes: '好世界')
  const r0 = ring.readFrom(0)
  const rTail = ring.readFrom(ring.earliest)
  emitTrace(c, 1, 'ring_utf8_trim', {
    okEmpty,
    ok1,
    ok2,
    total: ring.total,
    earliest: ring.earliest,
    lossyFrom0: r0.lossy,
    lossyFromEarliest: rTail.lossy,
    chunkCount: r0.chunks.length,
    text: r0.chunks[0]?.text ?? '',
    channel: r0.chunks[0]?.channel ?? '',
    gapBefore: r0.chunks[0]?.gapBefore ?? false,
  })

  // Trim drops head chunks down to cap and keeps latest
  const r2 = new OutputRing()
  r2.append('aa', undefined, 100)
  r2.append('bb', undefined, 100)
  r2.append('cc', undefined, 100)
  r2.trim(4)
  emitTrace(c, 2, 'ring_trim_head', {
    earliest: r2.earliest,
    total: r2.total,
    texts: r2.readFrom(0).chunks.map((ch) => ch.text),
    lossy: r2.readFrom(0).lossy,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case2EventHubRoutingAndContainment() {
  const c = 'case_2_event_hub_routing_and_containment'
  const warns: string[] = []
  const layers = new ScopedLayers(() => new JobLayer(), () => {})
  const hub = new JobEventHub(layers, (m) => warns.push(m))

  const root = new Context()
  const scopeA = { label: 'scope-a' }
  const scopeB = { label: 'scope-b' }
  const ctxA = createScope(root, scopeA).ctx
  const ctxB = createScope(root, scopeB).ctx
  const agentA = makeFakeAgent('a', ctxA) as any
  const agentB = makeFakeAgent('b', ctxB) as any

  const got: string[] = []
  const d1 = hub.subscribe(root, { owner: 'a' as any }, (ev) => got.push(`ownerA:${ev.type}`))
  const d2 = hub.subscribe(root, { owners: 'all' }, (ev) => {
    got.push(`all:${ev.type}`)
    if (ev.type === 'progress') throw new Error('boom')
  })
  const d3 = hub.subscribe(ctxA, { owners: 'scope' }, (ev) => got.push(`scopeA:${ev.type}`))
  const d4 = hub.subscribe(ctxB, { owners: 'scope' }, (ev) => got.push(`scopeB:${ev.type}`))

  hub.emit({ type: 'progress', job: { id: 'j1' } as any }, agentA)
  emitTrace(c, 1, 'hub_emit_a', {
    got: [...got],
    warnCount: warns.length,
    warnHasType: warns[0]?.includes('progress') ?? false,
  })

  got.length = 0
  d1()
  d2()
  hub.emit({ type: 'removed', job: { id: 'j1' } as any }, agentB)
  d3()
  d4()
  emitTrace(c, 2, 'hub_dispose_and_b', { got: [...got] })
  console.log(`CASE_PASS|${c}`)
}

async function case3PumpDrainAndSpill() {
  const c = 'case_3_pump_drain_and_spill'
  const appended: Array<{ text: string; opts?: any }> = []
  const spills: Array<{ index: number; path: string | undefined }> = []
  let round = 0
  const stop = makeDeferred<void>()
  const h = startPump(
    [
      {
        channel: 'stdout',
        read(fromByte) {
          round += 1
          if (round === 1) return { text: 'first', nextOffset: fromByte + 5, lossy: false, spillPath: '/tmp/s1' }
          if (round === 2) return { text: 'tail', nextOffset: fromByte + 4, lossy: true, spillPath: undefined }
          return { text: '', nextOffset: fromByte, lossy: false, spillPath: undefined }
        },
      },
    ],
    {
      append(text, opts) { appended.push({ text, opts }) },
      spill(index, path) { spills.push({ index, path }) },
    },
    1000,
    stop.promise,
  )
  // Initial sync drain happened immediately
  emitTrace(c, 1, 'pump_initial_drain', {
    count: appended.length,
    firstText: appended[0]?.text ?? '',
    firstSpill: spills[0]?.path ?? null,
  })
  stop.resolve()
  await h.done
  emitTrace(c, 2, 'pump_final_drain', {
    count: appended.length,
    secondText: appended[1]?.text ?? '',
    secondGap: appended[1]?.opts?.gapBefore ?? false,
    lastSpill: spills[spills.length - 1]?.path ?? null,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case4RegistryStartIsolationAndRead() {
  const c = 'case_4_registry_start_isolation_and_read'
  const ctx = new Context()
  ;(ctx as any).logger = { warn() {}, info() {} }
  const reg = new LocalJobRegistry(ctx, { maxConcurrentJobsPerOwner: 1, retainBytes: 100, settledRetainBytes: 4, pumpPollMs: 150 })

  // No controller attached -> JOB_CONTROLLER_UNAVAILABLE
  let noCtrlCode = ''
  try {
    reg.start({ kind: 'sh', label: 'l1', run: () => ({ cancel() {}, done: new Promise(() => {}) }) })
  } catch (e: any) {
    noCtrlCode = e.code ?? ''
  }

  const detach = reg.attachController('test-ctrl')
  const events: string[] = []
  reg.events.subscribe({ owners: 'all' }, (ev) => events.push(ev.type))

  const def = makeDeferred<any>()
  const id = reg.start({
    kind: 'sh',
    label: 'staged-job',
    run(handle) {
      handle.append('staged', { channel: 'stdout' })
      handle.updateProgress('p1')
      return { cancel() {}, done: def.promise }
    },
  })

  // Limit reached
  let limitCode = ''
  try {
    reg.start({ kind: 'sh', label: 'second', run: () => ({ cancel() {}, done: new Promise(() => {}) }) })
  } catch (e: any) {
    limitCode = e.code ?? ''
  }

  const r1 = reg.readAt(id, 0)
  const view1 = reg.get(id)
  emitTrace(c, 1, 'start_staged_and_limit', {
    noCtrlCode,
    limitCode,
    firstEvent: events[0] ?? '',
    eventCount: events.length,
    progress: view1.progress ?? '',
    readAtText: r1.chunks[0]?.text ?? '',
    total: view1.output.total,
  })

  // Settle and verify single result delivery + settled trim
  def.resolve({ status: 'completed', result: 'ok-res' })
  await new Promise((r) => setTimeout(r, 0))
  const read1 = reg.read(id)
  const read2 = reg.read(id)
  reg.remove(id)
  detach()
  emitTrace(c, 2, 'settle_read_and_remove', {
    read1Result: read1.result ?? null,
    read2Result: read2.result ?? null,
    read1Text: read1.chunks[0]?.text ?? '',
    afterTrimEarliest: read2.job.output.earliest,
    lastEvent: events[events.length - 1] ?? '',
  })
  console.log(`CASE_PASS|${c}`)
}

async function case5KillWaitAndGuardSource() {
  const c = 'case_5_kill_wait_and_guard_source'
  const warns: string[] = []
  const ctx = new Context()
  ;(ctx as any).logger = { warn(m: string) { warns.push(m) }, info() {} }
  const reg = new LocalJobRegistry(ctx, { maxConcurrentJobsPerOwner: 5, retainBytes: 100, settledRetainBytes: 16, pumpPollMs: 1000 })
  reg.attachController('ctrl')

  const def = makeDeferred<any>()
  const killReasons: string[] = []
  const id = reg.start({
    kind: 'bg',
    label: 'kill-me',
    output: [
      {
        read() { throw new Error('source blew up') },
      },
    ],
    run() {
      return {
        cancel(reason) { killReasons.push(reason ?? '') },
        done: def.promise,
      }
    },
  })
  const killRes = reg.kill(id, undefined, 'user stop')
  const waitP = reg.wait(id, 5000)
  def.resolve({ status: 'killed', detail: 'SIGTERM' })
  const wv = await waitP
  emitTrace(c, 1, 'kill_wait_and_guard', {
    killRes,
    killReason: killReasons[0] ?? '',
    status: wv.status,
    detail: wv.detail ?? '',
    warnHasSourceFail: warns.some((w) => w.includes('output source')),
    taskWaitCode: TASK_WAIT_TIMEOUT,
  })

  // Caller abort on wait rejects with AbortError
  const def2 = makeDeferred<any>()
  const id2 = reg.start({ kind: 'bg', label: 'abort-wait', run: () => ({ cancel() {}, done: def2.promise }) })
  const ac = new AbortController()
  let abortName = ''
  const wp2 = reg.wait(id2, 5000, undefined, ac.signal).catch((e: any) => { abortName = e.name ?? '' })
  ac.abort()
  await wp2
  def2.resolve({ status: 'completed' })
  await new Promise((r) => setTimeout(r, 0))
  emitTrace(c, 2, 'wait_abort_error', { abortName })
  console.log(`CASE_PASS|${c}`)
}

async function case6TeardownThrowingCancel() {
  const c = 'case_6_teardown_throwing_cancel'
  const warns: string[] = []
  const root = new Context()
  ;(root as any).logger = { warn(m: string) { warns.push(m) }, info() {} }
  let reg!: LocalJobRegistry
  const fiber = root.plugin({
    name: 'jobs-probe',
    apply(ctx: Context) {
      reg = new LocalJobRegistry(ctx, { maxConcurrentJobsPerOwner: 5, retainBytes: 100, settledRetainBytes: 16, pumpPollMs: 1000 })
      reg.attachController('ctrl')
    },
  })
  await new Promise((r) => setTimeout(r, 0))
  const seen: string[] = []
  const obsCtx = root.extend()
  obsCtx.effect(() => reg.events.subscribe({ owners: 'all' }, (ev) => seen.push(ev.type)))

  reg.start({
    kind: 'bad',
    label: 'throw-cancel',
    run() {
      return {
        cancel() { throw new Error('cannot stop') },
        done: new Promise(() => {}),
      }
    },
  })
  // Dispose plugin fiber triggers disposeAll -> throwing cancel force-fails with teardown cause
  await fiber.dispose()
  emitTrace(c, 1, 'teardown_force_fail', {
    seenTypes: seen,
    warnHasOrphan: warns.some((w) => w.includes('orphaned')),
  })
  emitTrace(c, 2, 'teardown_done', { ok: true })
  console.log(`CASE_PASS|${c}`)
}

async function main() {
  await case1OutputRingUtf8AndTrim()
  await case2EventHubRoutingAndContainment()
  await case3PumpDrainAndSpill()
  await case4RegistryStartIsolationAndRead()
  await case5KillWaitAndGuardSource()
  await case6TeardownThrowingCancel()
  console.log('ALL_SPEC_PASS|6')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
