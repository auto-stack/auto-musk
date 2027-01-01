import { Context } from './rc/vendor/cordis/src/index.ts'
import { remoteErrorOf } from './rc/packages/typert/protocol/src/index.ts'
import { RemoteStream } from './rc/packages/api/gateway/src/client/remote-stream.ts'
import { RemoteStreamCarrierError } from './rc/packages/api/gateway/src/client/stream-client.ts'
import { MutableSessionEventSource } from './rc/packages/api/session-controller/src/client/contract/events.ts'
import { mergeOrderedBaseline } from './rc/packages/api/session-controller/src/client/ordered-baseline.ts'
import { createScope, scopeIdentityOf, scopeOf } from './rc/packages/api/session-controller/src/client/scope.ts'
import { assertSessionWireEvent } from './rc/packages/api/session-controller/src/client/session-wire-event.ts'
import { resolvedClientTimeZone } from './rc/packages/api/session-controller/src/client/time-zone.ts'
import {
  historyEntries,
  historyRecordFirstSeq,
  historyRecordLastSeq,
} from './rc/packages/api/session-controller/src/client/sessions/history-records.ts'
import { flattenLineage } from './rc/packages/api/session-controller/src/client/sessions/lineage.ts'
import { Notifier } from './rc/packages/api/session-controller/src/client/sessions/notifier.ts'
import { ProjectionValueStore } from './rc/packages/api/session-controller/src/client/sessions/projection-store.ts'
import { ClientAssistantStream } from './rc/packages/api/session-controller/src/client/sessions/assistant-stream.ts'
import {
  SESSION_SEARCH_RESULT_LIMIT,
  SESSION_SEARCH_SNIPPET_MAX_CODE_POINTS,
  SessionEventStream,
  createSessionControlStream,
} from './rc/packages/api/session-controller/src/client/transport.ts'

function emit(cid: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: cid, step, op, ...fields })}`)
}

async function flush(): Promise<void> {
  for (let i = 0; i < 40; i += 1) await Promise.resolve()
}

function catchMsg(fn: () => void): string {
  try {
    fn()
    return 'NO_ERR'
  } catch (err) {
    const re = remoteErrorOf(err)
    if (re !== undefined) return `${re.code}:${re.message}`
    return err instanceof Error ? err.message : String(err)
  }
}

function evEntry(seq: number, type = 'user/message', data: unknown = { text: `m${seq}` }) {
  return { type: 'event' as const, event: { type, seq, time: 1000 + seq, data } }
}

function liveEntry(seq: number, attemptId: string, text: string) {
  return {
    type: 'transient' as const,
    event: {
      type: 'assistant/live-chunk' as const,
      seq,
      time: 1000 + Math.floor(seq),
      data: {
        attemptId,
        turn: 1,
        step: 1,
        chunk: { type: 'text-delta', index: 0, text },
      },
    },
  }
}

async function runCase1(): Promise<void> {
  const cid = 'case_1_events_ordered_baseline_and_wire'
  const src = new MutableSessionEventSource()
  const initSnap = src.getSnapshot()
  let calls = 0
  const unsubBad = src.subscribe(() => { throw new Error('boom') })
  const unsubGood = src.subscribe(() => { calls += 1 })
  // Duplicate subscribe should be deduped
  src.subscribe(() => { /* second */ })
  const good2 = () => { calls += 10 }
  src.subscribe(good2)
  src.subscribe(good2)
  const prevErr = console.error
  console.error = () => {}
  try {
    src.replace([evEntry(1), evEntry(2)], true)
    const rSnap = src.getSnapshot()
    const entA = rSnap.entries
    const entB = rSnap.entries
    src.prepend([evEntry(0)], false)
    const pSnap = src.getSnapshot()
    src.append(evEntry(3))
    src.append(liveEntry(3.5, 'att-1', 'hi'))
    src.settleAssistant('att-1', evEntry(4) as any)
    const s1Snap = src.getSnapshot()
    src.settleAssistant('att-2')
    const s2Snap = src.getSnapshot()
    unsubBad()
    unsubGood()
    const beforeUnsub = calls
    src.append(evEntry(5))
    emit(cid, 1, 'events_source', {
      initRev: initSnap.revision,
      initMore: initSnap.hasMore,
      initLen: initSnap.entries.length,
      replaceRev: rSnap.revision,
      replaceMore: rSnap.hasMore,
      lazySameRef: entA === entB,
      prependMore: pSnap.hasMore,
      prependSeqs: pSnap.entries.map(e => e.event.seq),
      s1Kind: s1Snap.change.kind,
      s1HasEntry: 'entry' in s1Snap.change,
      s1Seqs: s1Snap.entries.map(e => e.event.seq),
      s2HasEntry: 'entry' in s2Snap.change,
      callsBeforeUnsub: beforeUnsub,
      callsAfterUnsub: calls,
    })
  } finally {
    console.error = prevErr
  }

  // ordered-baseline + session-wire-event + time-zone
  const merged = mergeOrderedBaseline(
    [{ id: 'b', v: 1 }, { id: 'a', v: 1 }, { id: 'gone', v: 1 }],
    [{ id: 'new0', v: 2 }, { id: 'a', v: 2 }, { id: 'mid', v: 2 }, { id: 'b', v: 2 }, { id: 'b', v: 3 }, { id: 'tail', v: 2 }],
    (x: any) => x.id,
  )
  const nanMerged = mergeOrderedBaseline(
    [{ id: Number.NaN, v: 1 }],
    [{ id: Number.NaN, v: 2 }],
    (x: any) => x.id,
  )
  const wireOk = catchMsg(() => assertSessionWireEvent({
    type: 'custom/ping',
    seq: 0,
    time: 100,
    data: { text: 'ok' },
    ignorable: true,
  }))
  const wireNonObj = catchMsg(() => assertSessionWireEvent(null))
  const wireFunc = catchMsg(() => assertSessionWireEvent(() => {}))
  const wireExtra = catchMsg(() => assertSessionWireEvent({ type: 'x', seq: 0, time: 1, data: {}, extra: 1 }))
  const wireNegZero = catchMsg(() => assertSessionWireEvent({ type: 'x', seq: -0, time: 1, data: {} }))
  const wireIgnFalse = catchMsg(() => assertSessionWireEvent({ type: 'x', seq: 0, time: 1, data: {}, ignorable: false }))
  const wireNoData = catchMsg(() => assertSessionWireEvent({ type: 'x', seq: 0, time: 1 }))

  const origDtf = Intl.DateTimeFormat
  ;(Intl as any).DateTimeFormat = function () { return { resolvedOptions: () => ({ timeZone: 'Asia/Shanghai' }) } }
  const tzOk = resolvedClientTimeZone()
  ;(Intl as any).DateTimeFormat = function () { return { resolvedOptions: () => ({ timeZone: '' }) } }
  const tzErr = catchMsg(() => resolvedClientTimeZone())
  ;(Intl as any).DateTimeFormat = origDtf

  emit(cid, 2, 'baseline_wire_tz', {
    merged: merged.map((x: any) => `${x.id}:${x.v}`),
    nanLen: nanMerged.length,
    wireOk,
    wireNonObj,
    wireFunc,
    wireExtra,
    wireNegZero,
    wireIgnFalse,
    wireNoData,
    tzOk,
    tzErr,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function runCase2(): Promise<void> {
  const cid = 'case_2_scope_history_lineage_and_notifier'
  const ctx = new Context()
  const s1 = createScope(ctx, 'sess-1' as any)
  const s1b = createScope(ctx, 'sess-1' as any)
  const s2 = createScope(ctx, 'sess-2' as any)
  const seen: string[] = []
  ctx.on('ping' as any, () => { seen.push('global') })
  s1.ctx.on('ping' as any, () => { seen.push('s1') })
  s1b.ctx.on('ping' as any, () => { seen.push('s1b') })
  s2.ctx.on('ping' as any, () => { seen.push('s2') })
  s1.ctx.emit(s1.ctx, 'ping' as any)
  const afterS1 = [...seen]
  seen.length = 0
  s1.fiber.dispose()
  s1.ctx.emit(s1.ctx, 'ping' as any)
  const afterDisp = [...seen]
  s1b.fiber.dispose()
  s2.fiber.dispose()

  const recs = [
    { type: 'event', event: { seq: 5, type: 'x', time: 1, data: {} } },
    { type: 'event', event: { seq: 6, type: 'x', time: 2, data: {} } },
  ] as any
  const entries = historyEntries(recs)
  emit(cid, 1, 'scope_and_history', {
    rootScope: scopeOf(ctx) ?? 'NONE',
    s1Scope: scopeOf(s1.ctx),
    sameIdDistinctGen: scopeIdentityOf(s1.ctx) !== scopeIdentityOf(s1b.ctx),
    afterS1,
    afterDisp,
    histSameRef: entries === recs,
    firstSeq: historyRecordFirstSeq(recs[0]),
    lastSeq: historyRecordLastSeq(recs[1]),
  })

  // lineage + notifier
  const warns: string[] = []
  const origWarn = console.warn
  console.warn = (...args: any[]) => { warns.push(String(args[0])) }
  let rows: any[] = []
  try {
    rows = flattenLineage([
      { sessionId: 'root', updatedAt: 1, running: false, blank: false, agentAvailable: true },
      { sessionId: 'sub1', parentSessionId: 'root', origin: 'subagent', updatedAt: 2, running: true, blank: false },
      { sessionId: 'sub2', parentSessionId: 'sub1', origin: 'subagent', updatedAt: 3, running: false, blank: false },
      { sessionId: 'fork1', parentSessionId: 'root', updatedAt: 4, running: false, blank: false },
      { sessionId: 'orphan', parentSessionId: 'missing', origin: 'subagent', updatedAt: 5, running: false, blank: false },
      { sessionId: 'cycA', parentSessionId: 'cycB', origin: 'subagent', updatedAt: 6, running: false, blank: false },
      { sessionId: 'cycB', parentSessionId: 'cycA', origin: 'subagent', updatedAt: 7, running: false, blank: false },
    ] as any)
  } finally {
    console.warn = origWarn
  }

  let rebuilds = 0
  let notifies = 0
  const n = new Notifier(() => { rebuilds += 1 })
  n.markDirty()
  n.ensureFresh()
  const rAfterEnsure = rebuilds
  await flush()
  const nAfterUnobs = notifies
  const unsub = n.subscribe(() => { notifies += 1 })
  n.subscribe(() => {})
  const rafCbs: Array<() => void> = []
  const origRaf = (globalThis as any).requestAnimationFrame
  ;(globalThis as any).requestAnimationFrame = (cb: () => void) => { rafCbs.push(cb); return rafCbs.length }
  try {
    n.markFrameDirty()
    n.markFrameDirty() // dedup
    const rafQueued = rafCbs.length
    n.markDirty() // upgrade frame -> microtask
    await flush()
    const nAfterUpgrade = notifies
    for (const cb of rafCbs) cb() // stale frame must no-op
    const nAfterStaleRaf = notifies
    n.markFrameDirty()
    n.notifyNow()
    const nAfterNow = notifies
    const rAfterNow = rebuilds
    unsub()
    emit(cid, 2, 'lineage_and_notifier', {
      order: rows.map(r => `${r.sessionId}:${r.depth}`),
      rootHasAgentAvail: 'agentAvailable' in rows[0],
      warns,
      rAfterEnsure,
      nAfterUnobs,
      rafQueued,
      nAfterUpgrade,
      nAfterStaleRaf,
      nAfterNow,
      rAfterNow,
    })
  } finally {
    ;(globalThis as any).requestAnimationFrame = origRaf
  }
  console.log(`CASE_PASS|${cid}`)
}

async function runCase3(): Promise<void> {
  const cid = 'case_3_projection_store_and_assistant_stream'
  const store = new ProjectionValueStore()
  const fStr = store.faceOf('toString')
  const fStr2 = store.faceOf('toString')
  const fCtor = store.faceOf('constructor')
  let anyCalls = 0
  let strCalls = 0
  store.subscribeAny(() => { anyCalls += 1 })
  fStr.subscribe(() => { strCalls += 1 })
  store.applyCached({ toString: 'cached-ts', constructor: 'cached-ctor', extra: 'cached-extra' })
  const v1 = store.values()
  const v1Again = store.values()
  store.apply('toString', 'seq-10', 10 as any)
  store.apply('toString', 'seq-9-ignored', 9 as any)
  store.apply('toString', 'seq-10-ignored', 10 as any)
  const midToString = store.get('toString')
  const midToStringSeq = store.seqOf('toString')
  store.applyCached({ toString: 'cached-ignored', late: 'cached-late' })
  store.apply('newer', 'seq-20', 20 as any)
  store.seed({ asOfSeq: 15 as any, values: { toString: 'seeded-15', added: 'a-15' } })
  const afterSeed = {
    toString: store.get('toString'),
    toStringSeq: store.seqOf('toString'),
    constructor: store.get('constructor'),
    extra: store.get('extra'),
    late: store.get('late'),
    newer: store.get('newer'),
    newerSeq: store.seqOf('newer'),
    added: store.get('added'),
    frozen: Object.isFrozen(store.values()),
    faceStable: fStr === fStr2,
    ctorVal: fCtor.getSnapshot(),
  }
  await flush()
  store.clear()
  const afterClear = {
    toString: fStr.getSnapshot(),
    keys: Object.keys(store.values()),
    anyCalls,
    strCalls,
  }
  emit(cid, 1, 'projection_store', {
    v1SameRef: v1 === v1Again,
    v1Frozen: Object.isFrozen(v1),
    v1Keys: Object.keys(v1),
    midToString,
    midToStringSeq,
    afterSeed,
    afterClear,
  })

  // ClientAssistantStream
  const cas = new ClientAssistantStream()
  const replaced = cas.replace(
    [evEntry(10) as any],
    {
      revision: 2,
      activeAttempt: {
        attemptId: 'b1' as any,
        startedAfterSeq: 10,
        turn: 1,
        step: 1,
        nextIndex: 2,
        stream: [
          {
            type: 'text-chunks',
            time0: 2000,
            index: 0,
            dt: [1, 2],
            texts: ['he', 'll', 'o'],
          },
        ] as any,
      },
    } as any,
  )
  const rStartDup = cas.acceptFrame({ type: 'start', revision: 3, attemptId: 'b2', startedAfterSeq: 10, turn: 1, step: 1 } as any)
  const rReset = cas.replace([evEntry(10) as any])
  const rStart = cas.acceptFrame({ type: 'start', revision: 1, attemptId: 'a1', startedAfterSeq: 10, turn: 1, step: 1 } as any)
  const rChunk = cas.acceptFrame({ type: 'chunk', revision: 2, attemptId: 'a1', index: 0, time: 1100, chunk: { type: 'text-delta', index: 0, text: 'hi' } } as any)
  const rGap = cas.acceptFrame({ type: 'chunk', revision: 3, attemptId: 'a1', index: 5, time: 1101, chunk: { type: 'text-delta', index: 0, text: 'x' } } as any)
  const rStaged = cas.acceptDurable({ type: 'event', event: { type: 'assistant/message', surfaceOp: 'append', seq: 11, time: 1102, data: { turn: 1, step: 1, interrupted: false } } } as any)
  const rEnd = cas.acceptFrame({ type: 'end', revision: 4, attemptId: 'a1', index: 1, outcome: { kind: 'committed', eventType: 'assistant/message', seq: 11 } } as any)
  const rStepEnd = cas.acceptDurable({ type: 'event', event: { type: 'step/end', seq: 12, time: 1103, data: { turn: 1, step: 1 } } } as any)

  // Interrupted & abandonment
  cas.replace([evEntry(20) as any])
  cas.acceptFrame({ type: 'start', revision: 1, attemptId: 'a2', startedAfterSeq: 20, turn: 2, step: 1 } as any)
  cas.acceptDurable({ type: 'event', event: { type: 'assistant/message', surfaceOp: 'append', seq: 21, time: 1200, data: { turn: 2, step: 1, interrupted: true } } } as any)
  const rInt = cas.acceptFrame({ type: 'end', revision: 2, attemptId: 'a2', index: 0, outcome: { kind: 'committed', eventType: 'assistant/message', seq: 21 } } as any)
  cas.acceptFrame({ type: 'start', revision: 3, attemptId: 'a3', startedAfterSeq: 21, turn: 2, step: 2 } as any)
  const rAb = cas.acceptFrame({ type: 'end', revision: 4, attemptId: 'a3', index: 0, outcome: { kind: 'abandoned' } } as any)

  emit(cid, 2, 'assistant_stream', {
    replacedSeqs: replaced.map(e => e.event.seq),
    rResetLen: rReset.length,
    rStartDup: rStartDup?.type,
    rStart: rStart ?? 'NONE',
    rChunkSeq: rChunk?.type === 'transient' ? rChunk.entry.event.seq : -1,
    rGap: rGap?.type,
    rStaged: rStaged ?? 'NONE',
    rEnd: rEnd?.type,
    rStepRetire: rStepEnd?.type === 'publish' ? rStepEnd.retireAttemptId : 'NONE',
    rInt: rInt?.type,
    rAb: rAb?.type,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function runCase4(): Promise<void> {
  const cid = 'case_4_transport_control_and_event_streams'
  // Control stream test: accepted=false vs accepted=true
  let ctlMode: 'early-end' | 'carrier-end' = 'early-end'
  let ctlOpenCount = 0
  const ctlEvents: string[] = []
  const fakeConn: any = { generation: { getSnapshot: () => 1, subscribe: () => () => {} } }
  const ctlRemote: any = {
    $stream: (opts: any) => new RemoteStream(fakeConn, {
      name: opts.name,
      open: (signal: AbortSignal) => {
        ctlOpenCount += 1
        let idx = 0
        let parked: ((v: any) => void) | undefined
        const items = (ctlMode === 'carrier-end' && ctlOpenCount === 2)
          ? [{ type: 'baseline', cursor: 1, sessions: [] }]
          : []
        const shouldPark = ctlMode === 'carrier-end' && ctlOpenCount >= 3
        return {
          [Symbol.asyncIterator]() { return this },
          async next() {
            if (idx < items.length) return { value: items[idx++], done: false }
            if (shouldPark) {
              if (signal?.aborted) return { value: undefined, done: true }
              return new Promise((resolve) => {
                const done = () => {
                  parked = undefined
                  resolve({ value: undefined, done: true })
                }
                parked = done
                signal?.addEventListener('abort', done, { once: true })
              })
            }
            return { value: undefined, done: true }
          },
          async return() {
            parked?.({ value: undefined, done: true })
            parked = undefined
            return { value: undefined, done: true }
          },
        }
      },
      ended: opts.ended,
      ...(opts.carrierFailed ? { carrierFailed: opts.carrierFailed } : {}),
    }),
    session: { control: async function* () {} },
  }
  const ctlStream = createSessionControlStream(ctlRemote, {
    accept: (frame) => { ctlEvents.push(`accept:${frame.type}`) },
    carrierFailed: (err) => { ctlEvents.push(`carrier:${err.message}`) },
    failed: (err) => {
      const re = remoteErrorOf(err)
      ctlEvents.push(`fail:${re ? `${re.code}:${re.message}` : err instanceof Error ? err.message : String(err)}`)
    },
  })
  ctlStream.start()
  await flush()
  await ctlStream.dispose()

  ctlMode = 'carrier-end'
  const ctlEvents2: string[] = []
  const ctlStream2 = createSessionControlStream(ctlRemote, {
    accept: (frame) => { ctlEvents2.push(`accept:${frame.type}`) },
    carrierFailed: (err) => { ctlEvents2.push(`carrier:${err.message}`) },
    failed: (err) => {
      const re = remoteErrorOf(err)
      ctlEvents2.push(`fail:${re ? `${re.code}:${re.message}` : err instanceof Error ? err.message : String(err)}`)
    },
  })
  ctlStream2.start()
  await flush()
  await ctlStream2.dispose()

  emit(cid, 1, 'control_stream', {
    searchLim: SESSION_SEARCH_RESULT_LIMIT,
    snippetLim: SESSION_SEARCH_SNIPPET_MAX_CODE_POINTS,
    ctlEvents,
    ctlEvents2,
  })

  // SessionEventStream test
  let followCalls = 0
  let followReqSeen: any = null
  let followReturned = 0
  let pageCalls = 0
  let pageReqSeen: any = null
  const evPublished: string[] = []
  const evFailed: string[] = []
  const evCarriers: string[] = []
  const followFrames: any[] = [
    {
      type: 'snapshot',
      cursor: 2,
      records: [{ type: 'event', event: { type: 'custom/ping', seq: 2, time: 10, data: { text: 'b' } } }],
      hasMore: true,
      projections: { asOfSeq: 2, values: {} },
      assistantStream: { revision: 5 },
    },
    {
      type: 'assistant-stream',
      frame: { type: 'start', revision: 6, attemptId: 'a1', startedAfterSeq: 2, turn: 1, step: 1 },
    },
    {
      type: 'event',
      event: { type: 'custom/ping', seq: 3, time: 11, data: { text: 'c' } },
    },
  ]
  const evRemote: any = {
    $stream: (opts: any) => new RemoteStream(fakeConn, {
      name: opts.name,
      open: opts.open,
      ended: opts.ended,
      ...(opts.carrierFailed ? { carrierFailed: opts.carrierFailed } : {}),
    }),
    session: {
      follow: (req: any, signal?: AbortSignal) => {
        followCalls += 1
        followReqSeen = req
        let idx = 0
        let parked: ((v: any) => void) | undefined
        return {
          [Symbol.asyncIterator]() { return this },
          async next() {
            if (idx < followFrames.length) return { value: followFrames[idx++], done: false }
            if (signal?.aborted) return { value: undefined, done: true }
            return new Promise((resolve) => {
              const done = () => {
                parked = undefined
                resolve({ value: undefined, done: true })
              }
              parked = done
              signal?.addEventListener('abort', done, { once: true })
            })
          },
          async return() {
            followReturned += 1
            parked?.({ value: undefined, done: true })
            parked = undefined
            return { value: undefined, done: true }
          },
        }
      },
      page: async (req: any) => {
        pageCalls += 1
        pageReqSeen = req
        return {
          ok: true,
          value: {
            records: [{ type: 'event', event: { type: 'custom/ping', seq: 1, time: 9, data: { text: 'a' } } }],
            hasMore: false,
          },
        }
      },
    },
  }
  const evStream = new SessionEventStream(evRemote, { sessionId: 's1' } as any, {
    publish: (c) => {
      if (c.type === 'replace' || c.type === 'prepend') {
        evPublished.push(`${c.type}:${c.entries.length}:${c.hasMore}`)
      } else if (c.type === 'append') {
        evPublished.push(`append:${c.entry.event.seq}`)
      } else {
        evPublished.push(`asst:${c.frame.revision}`)
      }
    },
    carrierFailed: (e) => { evCarriers.push(e.message) },
    failed: (e) => { evFailed.push(e instanceof Error ? e.message : String(e)) },
  })
  const callsBeforeOpen = followCalls
  await evStream.open({ maxMessages: 10, turnWindow: 2 })
  await flush()
  await evStream.prepend({ maxMessages: 5 })
  await flush()
  await evStream.dispose()

  // Revision gap triggers RemoteStreamCarrierError
  const gapCarriers: string[] = []
  let gapRet = 0
  let gapOpenCalls = 0
  const gapStream = new SessionEventStream({
    $stream: (opts: any) => new RemoteStream(fakeConn, {
      name: opts.name,
      open: opts.open,
      ended: opts.ended,
      ...(opts.carrierFailed ? { carrierFailed: opts.carrierFailed } : {}),
    }),
    session: {
      follow: (_req: any, signal?: AbortSignal) => {
        gapOpenCalls += 1
        let idx = 0
        const items = gapOpenCalls === 1
          ? [
              { type: 'snapshot', cursor: -1, records: [], hasMore: false, assistantStream: { revision: 1 } },
              { type: 'assistant-stream', frame: { type: 'start', revision: 3, attemptId: 'x', startedAfterSeq: -1, turn: 1, step: 1 } },
            ]
          : [
              { type: 'snapshot', cursor: -1, records: [], hasMore: false, assistantStream: { revision: 1 } },
            ]
        let parked: ((v: any) => void) | undefined
        return {
          [Symbol.asyncIterator]() { return this },
          async next() {
            if (idx < items.length) return { value: items[idx++], done: false }
            if (signal?.aborted) return { value: undefined, done: true }
            return new Promise((resolve) => {
              const done = () => {
                parked = undefined
                resolve({ value: undefined, done: true })
              }
              parked = done
              signal?.addEventListener('abort', done, { once: true })
            })
          },
          async return() {
            gapRet += 1
            parked?.({ value: undefined, done: true })
            parked = undefined
            return { value: undefined, done: true }
          },
        }
      },
      page: async () => ({ ok: true, value: { records: [], hasMore: false } }),
    },
  } as any, { sessionId: 's2' } as any, {
    publish: () => {},
    carrierFailed: (e) => { gapCarriers.push(`${e instanceof RemoteStreamCarrierError}:${e.message}`) },
    failed: () => {},
  })
  await gapStream.open({})
  await flush()
  await gapStream.dispose()

  emit(cid, 2, 'event_stream', {
    callsBeforeOpen,
    followCalls,
    followActivate: followReqSeen?.activate,
    followAsst: followReqSeen?.assistantStream,
    followMax: followReqSeen?.maxMessages,
    followTurn: followReqSeen?.turnWindow,
    pageCalls,
    pageThrough: pageReqSeen?.throughSeq,
    pageMax: pageReqSeen?.maxMessages,
    evPublished,
    evFailedLen: evFailed.length,
    evCarriersLen: evCarriers.length,
    followReturned,
    gapCarriers,
    gapRet,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await runCase1()
  await runCase2()
  await runCase3()
  await runCase4()
  console.log('ALL_SPEC_PASS|4')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
