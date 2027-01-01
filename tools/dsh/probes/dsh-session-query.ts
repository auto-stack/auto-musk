import { Context } from './rc/vendor/cordis/src/index.ts'
import { SessionCorpus } from './rc/packages/session-query/session-query/src/corpus.ts'
import { SessionObservationReader } from './rc/packages/session-query/session-query/src/observation.ts'
import { SessionQueryEngine, SessionQueryError } from './rc/packages/session-query/session-query/src/index.ts'

function emit(caseId: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ case: caseId, step, op, ...payload }))
}

function makeHeader(id: string, createdAt: number, extra: Record<string, unknown> = {}): any {
  return { version: 4, id, createdAt, isSeeded: false, ...extra }
}

function makeUserEv(seq: number, time: number, id: string, text: string): any {
  return {
    type: 'user/message',
    seq,
    time,
    surfaceOp: 'append',
    data: { id, role: 'user', content: [{ type: 'text', text }], source: { kind: 'user' } },
  }
}

function makeTitleEv(seq: number, time: number, title: string): any {
  return {
    type: 'session/title',
    seq,
    time,
    data: { title, messageSeqs: [0], source: { kind: 'fallback' } },
  }
}

function makeLiveSession(id: string, createdAt: number, events: any[], extra: Record<string, unknown> = {}): any {
  const header = makeHeader(id, createdAt, extra)
  let snapshotCalls = 0
  return {
    id,
    header,
    inheritedEventCount: 0,
    get seq() { return events.length },
    get snapshotCalls() { return snapshotCalls },
    snapshotEvents(start = 0, end = events.length) {
      snapshotCalls += 1
      return events.slice(start, end)
    },
  }
}

function makeFakeCtx(liveSessions: any[], persistence?: any, projections?: any): any {
  const map = new Map<string, any>()
  for (const s of liveSessions) map.set(s.id, s)
  const sessions = {
    get: (id: string) => map.get(id),
    list: () => [...map.values()],
    prepare: (id: string, opts: any) => ({
      id,
      header: opts.meta,
      inheritedEventCount: opts.inheritedEventCount,
      seq: opts.seed.length,
      snapshotEvents: () => opts.seed,
    }),
  }
  const injectCallbacks: any[] = []
  const ctx: any = {
    sessions,
    get(name: string) {
      if (name === 'sessionPersistence') return persistence
      if (name === 'sessionProjections') return projections
      if (name === 'sessionProjectionCache') return undefined
      return undefined
    },
    inject(_deps: string[], cb: any) {
      if (persistence !== undefined) {
        const childCtx = {
          sessionPersistence: persistence,
          effect(fn: any) {
            injectCallbacks.push(fn())
          },
        }
        cb(childCtx)
      }
      return { dispose() { for (const d of injectCallbacks) d() } }
    },
    effect(fn: any) {
      return fn
    },
  }
  return ctx
}

class TestEngine extends SessionQueryEngine {
  async searchSessions(): Promise<any> { return { items: [] } }
  async searchEvents(): Promise<any> { return { items: [] } }
}

async function case1(): Promise<void> {
  const id = 'case_1_corpus_list_load_and_project_many'
  const liveS = makeLiveSession('s-live', 20, [makeUserEv(0, 1, 'm0', 'live')])
  const persistedS = {
    header: makeHeader('s-cold', 30),
    revision: 'r1',
    formatStatus: 'current',
    events: [makeUserEv(0, 1, 'c0', 'cold')],
  }
  const persistence: any = {
    identity: Symbol('p1'),
    async list() {
      return [{ header: persistedS.header, revision: persistedS.revision, formatStatus: persistedS.formatStatus }]
    },
    async open(sid: string) {
      if (sid === 's-corrupt') {
        const e = new Error('bad log')
        e.name = 'SessionPersistenceCorruptionError'
        throw e
      }
      return {
        header: persistedS.header,
        inheritedEventCount: 0,
        async read() { return { eventState: 'owned', events: persistedS.events } },
        async close() {},
      }
    },
  }
  const ctx = makeFakeCtx([liveS], persistence)
  const corpus = new SessionCorpus(ctx, 2)
  const listed = await corpus.listSessions()
  const loadedLive = await corpus.load('s-live' as any)
  loadedLive.header.id = 'mutated'
  const loadedCold = await corpus.load('s-cold' as any)
  let missingCode = ''
  try { await corpus.load('s-none' as any) } catch (e: any) { missingCode = e.code }
  emit(id, 1, 'corpus_list_load', {
    listedIds: listed.map((r) => r.header.id),
    listedLiveFlags: listed.map((r) => r.live),
    liveOrigUnmutated: liveS.header.id === 's-live',
    coldCount: loadedCold.events.length,
    missingCode,
  })

  const proj = await corpus.projectMany(
    ['s-live' as any, 's-cold' as any, 's-live' as any, 's-none' as any],
    (src) => ({ id: src.header.id, count: src.events.length }),
  )
  emit(id, 2, 'corpus_project_many', {
    statuses: proj.map((r) => r.status),
    ids: proj.map((r) => r.sessionId),
    values: proj.map((r) => r.status === 'fulfilled' ? r.value : (r.reason as any).code),
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_observation_cache_leases_and_lazy_live'
  const pId = Symbol('p')
  let loadCount = 0
  const store = new Map<string, any>([
    ['a', { header: makeHeader('a', 1), rev: 'v1', events: [makeUserEv(0, 1, 'ea', 'hi')] }],
    ['b', { header: makeHeader('b', 2), rev: 'v1', events: [makeUserEv(0, 2, 'eb', 'yo')] }],
    ['c', { header: makeHeader('c', 3), rev: 'v1', events: [makeUserEv(0, 3, 'ec', 'hey')] }],
  ])
  const persistence: any = {
    identity: pId,
    async stat(sid: string) {
      const rec = store.get(sid)
      if (rec === undefined) return undefined
      return { header: rec.header, revision: rec.rev }
    },
    async open(sid: string) {
      loadCount += 1
      const rec = store.get(sid)
      return {
        header: rec.header,
        inheritedEventCount: 0,
        async read() { return { eventState: 'owned', events: rec.events } },
        async close() {},
      }
    },
  }
  const liveS = makeLiveSession('live-1', 10, [makeUserEv(0, 1, 'l0', 'hello')])
  const ctx = makeFakeCtx([liveS], persistence, {
    snapshot: () => ({ snap: 'live' }),
    hydrate: () => ({ snap: 'prepared' }),
  })
  const reader = new SessionObservationReader(ctx, 2)
  const obsA1 = await reader.read('a' as any)
  const obsA2 = await reader.read('a' as any)
  const obsB = await reader.read('b' as any)
  const obsC = await reader.read('c' as any)
  const loadsBeforeDispose = loadCount
  const retainedA = obsA1.retain()
  obsA1[Symbol.dispose]()
  obsA2[Symbol.dispose]()
  retainedA[Symbol.dispose]()
  obsB[Symbol.dispose]()
  obsC[Symbol.dispose]()
  const obsAAfter = await reader.read('a' as any)
  const loadsAfterEvict = loadCount
  obsAAfter[Symbol.dispose]()
  emit(id, 1, 'obs_cache_and_leases', {
    source: obsA1.source,
    cursorA: obsA1.cursor,
    frozenEvents: Object.isFrozen(obsA1.events),
    projPrepared: (obsA1.projections as any).snap,
    loadsBeforeDispose,
    loadsAfterEvict,
  })

  const liveObs = await reader.read('live-1' as any)
  const callsBeforeEvents = liveS.snapshotCalls
  const ev1 = liveObs.events
  const ev2 = liveObs.events
  const callsAfterEvents = liveS.snapshotCalls
  const inspected = await reader.inspect('live-1' as any, (s) => s.id)
  liveObs[Symbol.dispose]()
  let retainAfterDispose = ''
  try { liveObs.retain() } catch (e: any) { retainAfterDispose = e.message }
  emit(id, 2, 'obs_live_lazy_and_inspect', {
    source: liveObs.source,
    cursor: liveObs.cursor,
    projLive: (liveObs.projections as any).snap,
    callsBeforeEvents,
    callsAfterEvents,
    sameEventsRef: ev1 === ev2,
    inspected,
    retainAfterDispose,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_engine_config_reads_titles_and_filters'
  const ctx = new Context() as any
  const evs = [makeUserEv(0, 1, 'u0', 'Hello World'), makeTitleEv(1, 2, 'My Title')]
  const liveS = makeLiveSession('eng-1', 50, evs)
  const fake = makeFakeCtx([liveS])
  ctx.sessions = fake.sessions
  ctx.get = fake.get
  ctx.inject = fake.inject
  ctx.effect = fake.effect

  let badCfgCode = ''
  try { new TestEngine(ctx, { readWindowMax: -1 }) } catch (e: any) { badCfgCode = e.code }
  const engine = new TestEngine(ctx, { readWindowMax: 2, persistedReadConcurrency: 2, preparedSessionCacheSize: 2 })
  const listed = await engine.listSessions()
  const filtered = await engine.filterSessions([{ kind: 'id', values: ['eng-1' as any] }])
  let badFilterCode = ''
  try { await engine.filterSessions([{ kind: 'nope' } as any]) } catch (e: any) { badFilterCode = e.code }
  emit(id, 1, 'engine_config_and_lists', {
    badCfgCode,
    listedIds: listed.map((r) => r.header.id),
    filteredIds: filtered.map((r) => r.header.id),
    badFilterCode,
  })

  const title = await engine.readTitle('eng-1' as any)
  const titleSnap = await engine.readTitleSnapshot('eng-1' as any)
  const evRecs = await engine.listEvents('eng-1' as any)
  const evFilt = await engine.filterEvents('eng-1' as any, [{ kind: 'text', text: 'hello' }])
  emit(id, 2, 'engine_titles_and_events', {
    title: title?.title ?? null,
    snapTitle: titleSnap.title?.title ?? null,
    evRecTypes: evRecs.map((r) => r.type),
    evFiltSeqs: evFilt.map((d) => d.seq),
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_engine_traces_and_read_event_window'
  const ctx = new Context() as any
  const evs = [
    makeUserEv(0, 1, 'u0', 'zero'),
    makeUserEv(1, 2, 'u1', 'one'),
    makeUserEv(2, 3, 'u2', 'two'),
  ]
  const liveRoot = makeLiveSession('r0', 10, evs)
  const liveChild = makeLiveSession('c0', 20, evs, { parentSession: 'r0' })
  const fake = makeFakeCtx([liveRoot, liveChild])
  ctx.sessions = fake.sessions
  ctx.get = fake.get
  ctx.inject = fake.inject
  ctx.effect = fake.effect

  const engine = new TestEngine(ctx, { readWindowMax: 1 })
  const surf = await engine.readSurface('r0' as any)
  const lin = await engine.traceSession('c0' as any)
  const trEv = await engine.traceEvent({ sessionId: 'r0' as any, seq: 1 as any })
  emit(id, 1, 'engine_surface_and_traces', {
    capturedThroughSeq: surf.capturedThroughSeq,
    surfaceSeqs: surf.events.map((e) => e.seq),
    linComplete: lin.complete,
    linAncestors: lin.ancestors.map((r) => r.header.id),
    trEvTargetSeq: trEv.target.seq,
    trEvSessionId: trEv.session.id,
  })

  const win = await engine.readEvent({ sessionId: 'r0' as any, seq: 1 as any, before: 1, after: 1 })
  let badWinCode = ''
  try { await engine.readEvent({ sessionId: 'r0' as any, seq: 1 as any, before: 2 }) } catch (e: any) { badWinCode = e.code }
  let missEvCode = ''
  try { await engine.readEvent({ sessionId: 'r0' as any, seq: 9 as any }) } catch (e: any) { missEvCode = e.code }
  const isSqe = (await engine.readEvent({ sessionId: 'r0' as any, seq: 9 as any }).catch((e) => e)) instanceof SessionQueryError
  emit(id, 2, 'engine_read_event', {
    startSeq: win.startSeq,
    endSeq: win.endSeq,
    eventSeqs: win.events.map((e) => e.seq),
    targetSharedInSlice: win.events[1] === win.target,
    badWinCode,
    missEvCode,
    isSqe,
  })
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
