import { Context } from './rc/vendor/cordis/src/index.ts'
import { remoteErrorOf } from './rc/packages/typert/protocol/src/index.ts'
import {
  EventListener,
  ListenerBuffer,
  ProjectionListener,
  eventItem,
} from './rc/packages/api/session-controller/src/history/listener.ts'
import { SessionAssistantStreamsListener } from './rc/packages/api/session-controller/src/history/assistant-stream.ts'
import {
  HistoryController,
  projections,
  resolveHistoryRequest,
  validateObservationAddress,
} from './rc/packages/api/session-controller/src/history/controller.ts'
import { StateListener } from './rc/packages/api/session-controller/src/state/listener.ts'
import { StateController } from './rc/packages/api/session-controller/src/state/controller.ts'
import { WebController } from './rc/packages/api/session-controller/src/web/controller.ts'

function emit(cid: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: cid, step, op, ...fields })}`)
}

async function flush(): Promise<void> {
  for (let i = 0; i < 40; i += 1) await Promise.resolve()
}

function errCodeOf(err: unknown): string {
  const re = remoteErrorOf(err)
  if (re !== undefined) return re.code
  if (err && typeof err === 'object' && 'code' in err && typeof (err as any).code === 'string') {
    return (err as any).code
  }
  return err instanceof Error ? err.message : String(err)
}

function catchCode(fn: () => void): string {
  try {
    fn()
    return 'NO_ERR'
  } catch (err) {
    return errCodeOf(err)
  }
}

async function catchCodeAsync(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn()
    return 'NO_ERR'
  } catch (err) {
    return errCodeOf(err)
  }
}

function makeFakeCtx() {
  const listeners: Record<string, Array<(...args: any[]) => any>> = {}
  const projListeners: Array<(session: any, changes: any, seq: number) => void> = []
  let throwOnEvent: string | undefined
  let effectCount = 0
  let disposedEffects = 0
  const ctx: any = {
    on: (ev: string, fn: any) => {
      if (throwOnEvent === ev) throw new Error(`on failed: ${ev}`)
      ;(listeners[ev] ??= []).push(fn)
      return () => {
        const arr = listeners[ev]
        if (!arr) return
        const idx = arr.indexOf(fn)
        if (idx >= 0) arr.splice(idx, 1)
      }
    },
    emit: (ev: string, ...args: any[]) => {
      for (const fn of [...(listeners[ev] ?? [])]) fn(...args)
    },
    effect: (fn: any) => {
      effectCount += 1
      const cleanup = fn()
      return () => {
        disposedEffects += 1
        if (typeof cleanup === 'function') cleanup()
      }
    },
    sessionProjections: {
      onEventChanged: (cb: any) => {
        if (throwOnEvent === 'proj') throw new Error('proj failed')
        projListeners.push(cb)
        return () => {
          const idx = projListeners.indexOf(cb)
          if (idx >= 0) projListeners.splice(idx, 1)
        }
      },
      snapshot: (s: any) => ({ asOfSeq: s.seq ?? 3, values: { title: `live-${s.id}` } }),
    },
    emitProj: (s: any, changes: any, seq: number) => {
      for (const cb of [...projListeners]) cb(s, changes, seq)
    },
    listenerCount: (ev: string) => (listeners[ev] ?? []).length,
    projListenerCount: () => projListeners.length,
    setThrowOnEvent: (ev: string | undefined) => { throwOnEvent = ev },
    effectStats: () => ({ effectCount, disposedEffects }),
  }
  return ctx
}

async function case1(): Promise<void> {
  const cid = 'case_1_listener_buffer_and_event_listener'
  // Step 1: eventItem + ListenerBuffer
  const eiNormal = eventItem({ type: 'event', session: {} as any, event: { seq: 2, type: 'x' } as any }, 2)
  const eiDup = eventItem({ type: 'event', session: {} as any, event: { seq: 1, type: 'x' } as any }, 2)
  const eiSkip = catchCode(() => eventItem({ type: 'event', session: {} as any, event: { seq: 4, type: 'x' } as any }, 2))
  const fakeSess: any = {
    firstLiveSeq: 1,
    snapshotEvents: (start: number, end: number) => {
      const out = []
      for (let i = start; i < end; i += 1) out.push({ seq: i, type: 'e' })
      return out
    },
  }
  const eiCr = eventItem({ type: 'created', session: fakeSess, end: 3 }, undefined)
  const eiCrEmpty = eventItem({ type: 'created', session: fakeSess, end: 3 }, 3)

  const ctx = makeFakeCtx()
  const ac = new AbortController()
  const lb = new ListenerBuffer<string>(ctx, ac.signal)
  const i1 = lb.createInput<number>(n => [`a:${n}`, `b:${n}`])
  const i2 = lb.createInput<number>(n => [`p:${n}`])
  i1.append(1)
  i2.prepend(0)
  const it = lb.items()[Symbol.asyncIterator]()
  const v1 = (await it.next()).value
  const v2 = (await it.next()).value
  const v3 = (await it.next()).value
  const secondConsumerErr = await catchCodeAsync(async () => { await lb.items()[Symbol.asyncIterator]().next() })
  lb.capture(() => { throw new Error('cap-boom') })
  const capErr = await catchCodeAsync(async () => { await it.next() })
  let lateOwnRan = false
  lb.own(() => { lateOwnRan = true })
  emit(cid, 1, 'listener_buffer_and_event_item', {
    eiNormalNext: eiNormal.next,
    eiDupLen: eiDup.events.length,
    eiSkip,
    eiCrLen: eiCr.events.length,
    eiCrNext: eiCr.next,
    eiCrEmptyLen: eiCrEmpty.events.length,
    order: [v1, v2, v3],
    secondConsumerErr,
    capErr,
    lateOwnRan,
  })

  // Step 2: EventListener + ProjectionListener
  const ctx2 = makeFakeCtx()
  const ac2 = new AbortController()
  const el = new EventListener(ctx2, 's1' as any, ac2.signal)
  el.setCursor(1)
  ctx2.emit('session/event', { id: 'other' }, { seq: 2, type: 'user/message' })
  ctx2.emit('session/event', { id: 's1' }, { seq: 1, type: 'user/message' })
  ctx2.emit('session/event', { id: 's1' }, { seq: 2, type: 'assistant/message' })
  const eIt = el.events()[Symbol.asyncIterator]()
  const evGot = (await eIt.next()).value as any
  await eIt.return!()
  const evCountAfterDispose = ctx2.listenerCount('session/event')

  const extBuf = new ListenerBuffer<any>(ctx2, new AbortController().signal)
  const elExt = new EventListener(ctx2, 's1' as any, new AbortController().signal, extBuf)
  const extEvErr = await catchCodeAsync(async () => { await elExt.events()[Symbol.asyncIterator]().next() })
  elExt[Symbol.dispose]()
  let extStillOpen = true
  try { extBuf.createInput(() => []) } catch { extStillOpen = false }
  extBuf[Symbol.dispose]()

  // Mid-batch disposal stop on session/created batch
  const mbAc = new AbortController()
  const mbQ = new ListenerBuffer<any>(ctx2, mbAc.signal)
  const mbEl = new EventListener(ctx2, 's-mb' as any, mbAc.signal, mbQ)
  const mbSess: any = {
    id: 's-mb',
    firstLiveSeq: 0,
    seq: 2,
    snapshotEvents: () => [{ seq: 0, type: 'u' }, { seq: 1, type: 'a' }],
  }
  ctx2.emit('session/created', mbSess)
  const mbIt = mbQ.items()[Symbol.asyncIterator]()
  const mbFirst = (await mbIt.next()).value as any
  mbEl[Symbol.dispose]()
  const mbNextP = mbIt.next()
  mbAc.abort()
  const mbSecond = await mbNextP

  ctx2.setThrowOnEvent('session/created')
  const elThrowErr = catchCode(() => { new EventListener(ctx2, 's1' as any, new AbortController().signal) })
  const evCountAfterThrow = ctx2.listenerCount('session/event')
  ctx2.setThrowOnEvent(undefined)

  const pl = new ProjectionListener(ctx2, 's1' as any, new AbortController().signal)
  ctx2.emitProj({ id: 'other' }, { title: 'no' }, 1)
  ctx2.emitProj({ id: 's1' }, { title: 'yes' }, 5)
  const pIt = pl.changes()[Symbol.asyncIterator]()
  const pGot = (await pIt.next()).value as any
  await pIt.return!()
  const projCountAfterDispose = ctx2.projListenerCount()
  emit(cid, 2, 'event_and_projection_listener', {
    evGotSeq: evGot.event.seq,
    evGotType: evGot.type,
    evCountAfterDispose,
    extEvErr,
    extStillOpen,
    midBatchFirstSeq: mbFirst.event.seq,
    midBatchDoneAfterDispose: mbSecond.done,
    elThrowErr,
    evCountAfterThrow,
    pGotType: pGot.type,
    pGotSeq: pGot.seq,
    pGotTitle: pGot.changes.title,
    projCountAfterDispose,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_assistant_streams_and_history_controller'
  // Step 1: SessionAssistantStreamsListener
  const ctx = makeFakeCtx()
  const sl = new SessionAssistantStreamsListener(ctx)
  const ac = new AbortController()
  const q = new ListenerBuffer<any>(ctx, ac.signal)
  const sub = sl.bind('s1' as any, ac.signal, q)
  const ag: any = { session: { id: 's1', seq: 0 } }
  ctx.emit('agent/assistant-stream', { agent: ag, frame: { type: 'start', revision: 1, attemptId: 'a1', turn: 1, step: 1 } })
  const snap1 = sub.snapshot()
  sub.setOrdinalCut(snap1.ordinal)
  ag.session.seq = 4
  ctx.emit('agent/assistant-stream', { agent: ag, frame: { type: 'chunk', revision: 2, attemptId: 'a1', index: 0, time: 10, chunk: { type: 'text-delta', index: 0, text: 'hi' } } })
  const qIt = q.items()[Symbol.asyncIterator]()
  const liveChunk = (await qIt.next()).value as any
  sub[Symbol.dispose]()
  ctx.emit('agent/disposed', { agent: ag })
  const q2 = new ListenerBuffer<any>(ctx, new AbortController().signal)
  const sub2 = sl.bind('s1' as any, new AbortController().signal, q2)
  const snapAfterDispose = sub2.snapshot()
  sub2[Symbol.dispose]()
  q2[Symbol.dispose]()
  q[Symbol.dispose]()
  emit(cid, 1, 'assistant_streams_listener', {
    snap1Rev: snap1.baseline.revision,
    snap1Seq: snap1.baseline.activeAttempt?.startedAfterSeq ?? null,
    snap1Ord: snap1.ordinal,
    liveChunkType: liveChunk.type,
    liveFrameRev: liveChunk.frame.revision,
    afterDispRev: snapAfterDispose.baseline.revision,
  })

  // Step 2: HistoryController
  const hCtx = makeFakeCtx()
  let obsDisposed = 0
  const evs: any[] = [
    { type: 'user/message', seq: 0, surfaceOp: 'append' },
    { type: 'assistant/message', seq: 1, surfaceOp: 'append' },
    { type: 'assistant/message', seq: 2, surfaceOp: 'append' },
    { type: 'assistant/message', seq: 3, surfaceOp: 'append' },
  ]
  const liveMap = new Map<string, any>([['live-1', { id: 'live-1', seq: 9 }]])
  hCtx.sessions = { get: (id: string) => liveMap.get(id) }
  hCtx.get = (k: string) => {
    if (k === 'sessionPersistence') {
      return {
        stat: async (id: string) => id === 'mig-1'
          ? { formatStatus: 'migration-required', header: { id } }
          : undefined,
      }
    }
    if (k === 'sessionProjectionCache') {
      return { cachedSnapshot: () => ({ values: { title: 'cached' } }) }
    }
    return undefined
  }
  hCtx.sessionQuery = {
    observeSession: async (sid: string) => {
      if (sid === 'missing') throw Object.assign(new Error('nope'), { code: 'SESSION_QUERY_SESSION_NOT_FOUND' })
      if (sid === 'aborted') throw Object.assign(new Error('stop now'), { code: 'SESSION_QUERY_ABORTED' })
      return {
        header: { id: sid, origin: 'user', cwd: sid === 'nocwd' ? undefined : '/w' },
        cursor: 3,
        events: evs,
        inheritedEventCount: 0,
        projections: { asOfSeq: 3, values: { title: 'cold' } },
        source: 'prepared',
        retain: () => ({ [Symbol.dispose]() {} }),
        [Symbol.dispose]() { obsDisposed += 1 },
      }
    },
  }
  const hc = new HistoryController(hCtx)
  const negZeroThrough = catchCode(() => resolveHistoryRequest({ address: { kind: 'session', sessionId: 's1' } as any, throughSeq: -0 }))
  const negZeroBefore = catchCode(() => resolveHistoryRequest({ address: { kind: 'session', sessionId: 's1' } as any, beforeSeq: -0 }))
  const badThrough = catchCode(() => resolveHistoryRequest({ address: { kind: 'session', sessionId: 's1' } as any, throughSeq: -2 }))
  const defReq = resolveHistoryRequest({ address: { kind: 'session', sessionId: 's1' } as any })
  const noCwdErr = catchCode(() => validateObservationAddress({ kind: 'session', sessionId: 's1' } as any, { header: {}, inheritedEventCount: 0 } as any))
  const noProjErr = catchCode(() => projections({ projections: undefined } as any))
  const evPage = await hc.events({ address: { kind: 'session', sessionId: 'cold-1' } as any, maxMessages: 2 }, new AbortController().signal)
  const evMissErr = await catchCodeAsync(() => hc.events({ address: { kind: 'session', sessionId: 'missing' } as any }, new AbortController().signal))
  const projEmptyErr = await catchCodeAsync(() => hc.projections({ sessionId: '' as any }, new AbortController().signal))
  const projLive = await hc.projections({ sessionId: 'live-1' as any }, new AbortController().signal) as any
  const projMig = await hc.projections({ sessionId: 'mig-1' as any }, new AbortController().signal) as any
  const projMiss = await hc.projections({ sessionId: 'missing' as any }, new AbortController().signal)
  const asstOut = await hc.assistantOutput('cold-1' as any, 0, 3, 2, new AbortController().signal)
  const abortObsErr = await catchCodeAsync(() => hc.usingObservation({ sessionId: 'aborted' as any, projection: false }, new AbortController().signal))
  const dispBefore = obsDisposed
  const cbErr = await catchCodeAsync(() => hc.usingObservation({ sessionId: 'cold-1' as any, projection: false }, new AbortController().signal, () => { throw new Error('cb-boom') }))
  const cbRawCode = await catchCodeAsync(() => hc.usingObservation({ sessionId: 'cold-1' as any, projection: false }, new AbortController().signal, () => { throw Object.assign(new Error('inner'), { code: 'SESSION_QUERY_SESSION_NOT_FOUND' }) }))
  const dispAfterCbErr = obsDisposed > dispBefore
  emit(cid, 2, 'history_controller', {
    negZeroThrough,
    negZeroBefore,
    badThrough,
    defMax: defReq.maxMessages,
    noCwdErr,
    noProjErr,
    evCursor: evPage.cursor,
    evLen: evPage.records.length,
    evMore: evPage.hasMore,
    evMissErr,
    projEmptyErr,
    projLiveKind: projLive.kind,
    projLiveTitle: projLive.values.title,
    projMigKind: projMig.kind,
    projMigTitle: projMig.values.title,
    projMissIsNull: projMiss === null,
    asstLen: asstOut.records.length,
    asstFirstSeq: (asstOut.records[0].event as any).seq,
    asstTrunc: asstOut.truncated,
    abortObsErr,
    cbErr,
    cbRawCode,
    dispAfterCbErr,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_state_listener_and_state_controller'
  // Step 1: StateListener
  const ctx = makeFakeCtx()
  const preAb = new AbortController()
  preAb.abort()
  const preAbErr = catchCode(() => { new StateListener(ctx, 's1' as any, preAb.signal, async () => ({} as any)) })
  let reads = 0
  const ac = new AbortController()
  const sl = new StateListener(ctx, 's1' as any, ac.signal, async () => {
    reads += 1
    return { cursor: reads, active: true, running: false, queue: [], pendingInput: [] }
  })
  const it = sl.observeStates()[Symbol.asyncIterator]()
  const r1 = await it.next()
  const rev1 = (r1.value as any).revision
  ctx.emit('session/event', { id: 'other' }, { seq: 0 })
  const stillCurAfterOther = sl.isCurrent(rev1)
  ctx.emit('session/event', { id: 's1' }, { seq: 0 })
  ctx.emit('agent/status', { agent: { id: 's1' } })
  const notCurAfterSelf = !sl.isCurrent(rev1)
  const r2 = await it.next()
  const rev2 = (r2.value as any).revision
  await it.return!()
  const evLeft = ctx.listenerCount('session/event') + ctx.listenerCount('agent/status')
  emit(cid, 1, 'state_listener', {
    preAbThrew: preAbErr !== 'NO_ERR',
    rev1,
    stillCurAfterOther,
    notCurAfterSelf,
    rev2,
    readCount: reads,
    evLeft,
  })

  // Step 2: StateController
  const sCtx = makeFakeCtx()
  const liveAgent: any = {
    id: 's1',
    status: 'running',
    session: { id: 's1', seq: 5, header: { id: 's1', origin: 'user', cwd: '/w' } },
    inbox: {
      nextTurn: [{ id: 'm1', source: { kind: 'user', rpcId: 'rpc-1' }, content: ['a'] }],
      nextStep: [
        { id: 'm2', source: { kind: 'user' }, content: ['b'] },
        { id: 'm3', source: { kind: 'system' }, content: ['c'] },
      ],
    },
    whenIdle: async () => undefined,
  }
  sCtx.agents = { get: (id: string) => id === 's1' ? liveAgent : undefined }
  sCtx.sessions = { get: (id: string) => id === 's1' ? liveAgent.session : undefined }
  sCtx.typertGateway = {
    getPendingRemoteEvents: () => [
      { agentId: 's1', event: 'approval/request' },
      { agentId: 's1', event: 'approval/request' },
      { agentId: 's1', event: 'user-questions/request' },
      { agentId: 's1', event: 'custom/ev' },
      { agentId: 'other', event: 'approval/request' },
    ],
  }
  sCtx.sessionQuery = {
    observeSession: async (sid: string) => ({
      header: { id: sid, origin: 'user', cwd: sid === 'nocwd' ? undefined : '/w' },
      cursor: 4,
      events: [
        { type: 'user/message', seq: 0, surfaceOp: 'append' },
        { type: 'assistant/message', seq: 1, surfaceOp: 'append' },
        { type: 'assistant/message', seq: 2, surfaceOp: 'append' },
        { type: 'assistant/message', seq: 3, surfaceOp: 'append' },
        { type: 'assistant/message', seq: 4, surfaceOp: 'append' },
      ],
      inheritedEventCount: 0,
      source: 'prepared',
      [Symbol.dispose]() {},
    }),
  }
  const hc = new HistoryController(sCtx)
  const sc = new StateController(sCtx, hc)
  const stLive = await sc.state({ sessionId: 's1' as any }, new AbortController().signal)
  const waitBadAfter = await catchCodeAsync(() => sc.wait({ sessionId: 's1' as any, afterSeq: -0 }, new AbortController().signal))
  const waitBadMax = await catchCodeAsync(() => sc.wait({ sessionId: 's1' as any, maxMessages: 0 }, new AbortController().signal))
  const waitBadTo = await catchCodeAsync(() => sc.wait({ sessionId: 's1' as any, timeoutMs: 0 }, new AbortController().signal))
  const wInput = await sc.wait({ sessionId: 's1' as any, afterSeq: 1, maxMessages: 2 }, new AbortController().signal)
  emit(cid, 2, 'state_controller', {
    liveCursor: stLive.cursor,
    liveActive: stLive.active,
    liveRunning: stLive.running,
    qPlacements: stLive.queue?.map(q => q.placement) ?? [],
    q0HasRpc: stLive.queue?.[0].rpcId === 'rpc-1',
    q1HasRpc: stLive.queue?.[1].rpcId !== undefined,
    pendingInput: stLive.pendingInput,
    waitBadAfter,
    waitBadMax,
    waitBadTo,
    waitReason: wInput.reason,
    waitOutLen: wInput.output.records.length,
    waitOutTrunc: wInput.output.truncated,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case4(): Promise<void> {
  const cid = 'case_4_web_controller_follow'
  // Step 1: follow snapshot + live event + live assistant stream
  const ctx = makeFakeCtx()
  let obsDisposed = 0
  let promoted = 0
  let promoDisposed = 0
  let obsSource = 'prepared'
  let obsOrigin = 'user'
  let promoThrow = false
  ctx.sessionQuery = {
    observeSession: async (sid: string) => {
      if (sid === 'missing-sub') throw Object.assign(new Error('missing'), { code: 'SESSION_QUERY_SESSION_NOT_FOUND' })
      return {
        header: { id: sid, origin: obsOrigin, cwd: '/w' },
        cursor: 1,
        events: [
          { type: 'user/message', seq: 0, surfaceOp: 'append' },
          { type: 'assistant/message', seq: 1, surfaceOp: 'append' },
        ],
        inheritedEventCount: 0,
        projections: { asOfSeq: 1, values: { title: 'snap' } },
        source: obsSource,
        retain: () => ({ [Symbol.dispose]() { promoDisposed += 1 } }),
        [Symbol.dispose]() { obsDisposed += 1 },
      }
    },
  }
  const hc = new HistoryController(ctx)
  const wc = new WebController(ctx, hc, () => {
    if (promoThrow) throw new Error('promote-boom')
    promoted += 1
  })
  const ac = new AbortController()
  const it = wc.follow({ address: { kind: 'session', sessionId: 's1' } as any, assistantStream: true }, ac.signal)[Symbol.asyncIterator]()
  const open = await it.next()
  const snap = open.value as any
  ctx.emit('session/event', { id: 's1' }, { seq: 1, type: 'assistant/message' })
  ctx.emit('session/event', { id: 's1' }, { seq: 2, type: 'user/message' })
  ctx.emit('agent/assistant-stream', { agent: { session: { id: 's1', seq: 3 } }, frame: { type: 'start', revision: 1, attemptId: 'a1', turn: 1, step: 1 } })
  const f1 = (await it.next()).value as any
  const f2 = (await it.next()).value as any
  await it.return!()
  emit(cid, 1, 'web_follow_snapshot_and_stream', {
    snapType: snap.type,
    snapCursor: snap.cursor,
    snapTitle: snap.projections.values.title,
    snapHasAsst: snap.assistantStream !== undefined,
    f1Type: f1.type,
    f1Seq: f1.event.seq,
    f2Type: f2.type,
    f2StartAfter: f2.frame.startedAfterSeq,
    obsDisposedAfter1: obsDisposed > 0,
    promoted1: promoted,
  })

  // Step 2: promote + error rollback + missing subagent
  const it2 = wc.follow({ address: { kind: 'session', sessionId: 's1' } as any, activate: true }, new AbortController().signal)[Symbol.asyncIterator]()
  await it2.next()
  await it2.return!()
  const promotedAfterPrepared = promoted

  obsOrigin = 'subagent'
  const it3 = wc.follow({ address: { kind: 'session', sessionId: 's1' } as any, activate: true }, new AbortController().signal)[Symbol.asyncIterator]()
  await catchCodeAsync(() => it3.next())
  const promotedAfterSub = promoted

  obsOrigin = 'user'
  promoThrow = true
  const it4 = wc.follow({ address: { kind: 'session', sessionId: 's1' } as any, activate: true }, new AbortController().signal)[Symbol.asyncIterator]()
  const promoErr = await catchCodeAsync(() => it4.next())
  const promoDisposedOnThrow = promoDisposed > 0

  promoThrow = false
  const it5 = wc.follow({ address: { kind: 'subagent', parentSessionId: 'p1', childSessionId: 'missing-sub', mode: 'sync' } as any }, new AbortController().signal)[Symbol.asyncIterator]()
  const missSubErr = await catchCodeAsync(() => it5.next())
  emit(cid, 2, 'web_follow_promote_and_errors', {
    promotedAfterPrepared,
    promotedAfterSub,
    promoErr,
    promoDisposedOnThrow,
    missSubErr,
  })
  console.log(`CASE_PASS|${cid}`)
}

await case1()
await flush()
await case2()
await flush()
await case3()
await flush()
await case4()
await flush()
console.log('ALL_SPEC_PASS|4')
