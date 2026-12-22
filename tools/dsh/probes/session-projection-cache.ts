import { Context } from '@deepseek-ai/cordis'
import SessionStore, { SessionId, SessionLogOffset, SessionSeq } from '@deepseek-ai/dsh-session'
import type { SessionEvent, SessionHeader } from '@deepseek-ai/dsh-session'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import SessionProjectionCache, {
  checkpointRecord,
  checkpointRow,
  projectionCacheDomainSpec,
} from '@deepseek-ai/dsh-session-projection-cache'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

async function settle(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

function errName(e: unknown): string {
  return e instanceof Error ? e.name : 'non-error'
}

interface FakeStorageState {
  data: Map<string, unknown>
  putCount: number
  failNextPut: boolean
}

function makeFakeStorageDomain(state: FakeStorageState) {
  const table = {
    get(id: string) {
      return state.data.get(id)
    },
    async put(id: string, value: unknown) {
      if (state.failNextPut) {
        state.failNextPut = false
        throw new Error('disk full')
      }
      const parsed = checkpointRecord.parse(value)
      state.data.set(id, parsed)
      state.putCount += 1
    },
  }
  const domain = {
    table(_name: string) {
      return table
    },
    async close() {},
  }
  return {
    async open(_spec: unknown) {
      return domain
    },
  }
}

function makeHeader(
  id: string,
  version: number,
  createdAt: number,
  opts: { cwd?: string; isSeeded?: boolean } = {},
): SessionHeader {
  const h: Record<string, unknown> = {
    version,
    id: SessionId(id),
    createdAt,
    isSeeded: opts.isSeeded ?? false,
  }
  if (opts.cwd !== undefined) h.cwd = opts.cwd
  return h as unknown as SessionHeader
}

const numSchema = {
  parse(v: unknown): number {
    if (typeof v !== 'number' || Number.isNaN(v)) throw new Error('expected number')
    return v
  },
}
const nonnegNumSchema = {
  parse(v: unknown): number {
    if (typeof v !== 'number' || Number.isNaN(v) || v < 0) throw new Error('expected non-negative number')
    return v
  },
}
const strSchema = {
  parse(v: unknown): string {
    if (typeof v !== 'string') throw new Error('expected string')
    return v
  },
}
const strOrNullSchema = {
  parse(v: unknown): string | null {
    if (typeof v !== 'string' && v !== null) throw new Error('expected string or null')
    return v
  },
}
const anySchema = {
  parse(v: unknown): unknown {
    return v
  },
}

function makeAddEvent(seq: number, n: number): SessionEvent {
  return {
    type: 'test/add',
    seq: SessionSeq(seq),
    time: 100 + seq,
    data: { n },
  } as unknown as SessionEvent
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_spec_schema_and_opaque_json'
  const opaqueVal = Object.defineProperty({}, '__proto__', {
    value: { kept: 'yes' },
    enumerable: true,
    configurable: true,
    writable: true,
  }) as Record<string, unknown>
  opaqueVal.constructor = { tag: 'ctor' }

  const rowNeg1 = checkpointRow.parse({ ver: 1, seq: -1, val: opaqueVal })
  const rowPos = checkpointRow.parse({ ver: 2, seq: 4, val: { ok: true } })
  const hasProto = Object.prototype.hasOwnProperty.call(rowNeg1.val as object, '__proto__')
  const hasCtor = Object.prototype.hasOwnProperty.call(rowNeg1.val as object, 'constructor')

  let badNan = false
  try {
    checkpointRow.parse({ ver: 1, seq: 0, val: Number.NaN })
  } catch {
    badNan = true
  }
  let badNegZero = false
  try {
    checkpointRow.parse({ ver: 1, seq: 0, val: { z: -0 } })
  } catch {
    badNegZero = true
  }
  let badUndef = false
  try {
    checkpointRow.parse({ ver: 1, seq: 0, val: undefined })
  } catch {
    badUndef = true
  }

  trace(c, 1, 'spec_identity_and_row_schema', {
    specName: projectionCacheDomainSpec.name,
    specVersion: projectionCacheDomainSpec.version,
    compatVersions: [...(projectionCacheDomainSpec.compatibleVersions ?? [])],
    invalidRecords: projectionCacheDomainSpec.invalidRecords ?? '',
    layout: projectionCacheDomainSpec.layout ?? '',
    rowNeg1Seq: rowNeg1.seq,
    rowPosSeq: rowPos.seq,
    hasProto,
    hasCtor,
    badNan,
    badNegZero,
    badUndef,
  })

  const cyclic: Record<string, unknown> = {}
  cyclic.self = cyclic
  let badCycle = false
  try {
    checkpointRow.parse({ ver: 1, seq: 0, val: cyclic })
  } catch {
    badCycle = true
  }

  const ctx = new Context()
  const storeState: FakeStorageState = { data: new Map(), putCount: 0, failNextPut: false }
  ctx.provide('storageDomain', makeFakeStorageDomain(storeState) as never)
  await ctx.plugin(SessionStore)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(SessionProjectionCache, { writeEveryEvents: 3, writeIntervalMs: 5000 })

  const sample = ctx.sessions.create(SessionId('s-inh'))
  let unseededErr = ''
  try {
    ctx.sessionProjectionCache.coldSnapshot(
      makeHeader('s-inh', sample.header.version, 50, { isSeeded: false }),
      SessionLogOffset(1),
      [],
    )
  } catch (e) {
    unseededErr = errMsg(e)
  }

  trace(c, 2, 'unseeded_nonzero_cut_and_cycle', {
    badCycle,
    unseededErr,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_write_policy_and_fail_soft'
  const warns: string[] = []
  const ctx = new Context()
  const storeState: FakeStorageState = { data: new Map(), putCount: 0, failNextPut: false }
  ctx.provide('storageDomain', makeFakeStorageDomain(storeState) as never)
  ctx.logger.warn = (msg: unknown) => {
    warns.push(String(msg))
  }
  await ctx.plugin(SessionStore)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.sessionProjections.register({
    key: 'counter' as never,
    stateVersion: 1,
    stateSchema: numSchema,
    init: () => 0,
    apply: (s: number, ev: SessionEvent) => ev.type === 'test/add' ? s + ((ev.data as { n: number }).n) : s,
    wire: {
      viewSchema: numSchema,
      view: (s: number) => s,
    },
  } as never)
  await ctx.plugin(SessionProjectionCache, { writeEveryEvents: 3, writeIntervalMs: 5000 })

  let session!: ReturnType<typeof ctx.sessions.create>
  const owner = await ctx.plugin(Object.assign((inner: Context) => {
    session = inner.sessions.create(SessionId('s-wp'))
  }, { inject: ['sessions'] }))
  await settle()
  const afterCreatePuts = storeState.putCount
  const afterCreateSnap = ctx.sessionProjectionCache.cachedSnapshot(session.header)

  session.append('test/add' as never, { n: 1 } as never)
  session.append('test/add' as never, { n: 2 } as never)
  await settle()
  const afterTwoPuts = storeState.putCount

  session.append('test/add' as never, { n: 3 } as never)
  await settle()
  const afterThreePuts = storeState.putCount
  const afterThreeCounter = (ctx.sessionProjectionCache.cachedSnapshot(session.header)?.values as Record<string, unknown> | undefined)?.counter ?? -1

  session.append('turn/end' as never, { turn: 1 } as never)
  await settle()
  const afterTurnEndPuts = storeState.putCount

  trace(c, 1, 'create_turn_end_and_count_threshold', {
    afterCreatePuts,
    afterCreateAsOf: afterCreateSnap?.asOfSeq ?? -99,
    afterTwoPuts,
    afterThreePuts,
    afterThreeCounter,
    afterTurnEndPuts,
  })

  storeState.failNextPut = true
  session.append('turn/end' as never, { turn: 2 } as never)
  await settle()
  const warnedTurnEnd = warns.some(w => w.includes('turn/end') && w.includes('failed (cache stays stale)'))

  session.append('test/add' as never, { n: 4 } as never)
  await owner.dispose()
  await settle()
  const afterDetachPuts = storeState.putCount
  const afterDetachCounter = (ctx.sessionProjectionCache.cachedSnapshot(session.header)?.values as Record<string, unknown> | undefined)?.counter ?? -1

  await ctx.sessionProjections.register({
    key: 'badJson' as never,
    stateVersion: 1,
    stateSchema: anySchema,
    init: () => Number.NaN,
    apply: (s: unknown) => s,
  } as never)
  const badSession = ctx.sessions.create(SessionId('s-bad'))
  await settle()
  let nonJsonName = ''
  let nonJsonHasMsg = false
  try {
    await ctx.sessionProjectionCache.write(badSession)
  } catch (e) {
    nonJsonName = errName(e)
    nonJsonHasMsg = errMsg(e).includes('not losslessly JSON-serializable')
  }

  trace(c, 2, 'detach_fail_soft_and_non_json_reject', {
    warnedTurnEnd,
    afterDetachPuts,
    afterDetachCounter,
    nonJsonName,
    nonJsonHasMsg,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_listing_identity_and_predecessor'
  const ctx = new Context()
  const storeState: FakeStorageState = { data: new Map(), putCount: 0, failNextPut: false }
  ctx.provide('storageDomain', makeFakeStorageDomain(storeState) as never)
  await ctx.plugin(SessionStore)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.sessionProjections.register({
    key: 'title' as never,
    stateVersion: 1,
    stateSchema: strOrNullSchema,
    init: () => null,
    apply: (s: string | null) => s,
    wire: {
      viewSchema: strOrNullSchema,
      view: (s: string | null) => s,
    },
  } as never)
  await ctx.sessionProjections.register({
    key: 'counter' as never,
    stateVersion: 1,
    stateSchema: numSchema,
    init: () => 0,
    apply: (s: number) => s,
    wire: {
      viewSchema: numSchema,
      view: (s: number) => s,
    },
  } as never)
  await ctx.sessionProjections.register({
    key: 'hostOnly' as never,
    stateVersion: 1,
    stateSchema: strSchema,
    init: () => '',
    apply: (s: string) => s,
  } as never)
  await ctx.plugin(SessionProjectionCache, { writeEveryEvents: 3, writeIntervalMs: 5000 })

  const refSession = ctx.sessions.create(SessionId('s-ref'))
  const curVer = refSession.header.version

  storeState.data.set('s-mix', {
    identity: { formatVersion: curVer, createdAt: 1000, cwd: '/repo', isSeeded: false, inheritedEventCount: 0 },
    rows: {
      title: { ver: 1, seq: 5, val: 'Hello' },
      counter: { ver: 1, seq: 2, val: 9 },
      hostOnly: { ver: 1, seq: 1, val: 'secret' },
    },
  })
  storeState.data.set('s-pred-old', {
    identity: { formatVersion: curVer - 1, createdAt: 2000, isSeeded: false },
    rows: {
      title: { ver: 1, seq: 3, val: 'Old Title' },
      counter: { ver: 1, seq: 3, val: 7 },
    },
  })
  storeState.data.set('s-pred-none', {
    identity: { createdAt: 3000, isSeeded: false },
    rows: {
      title: { ver: 1, seq: 1, val: 'No Fmt' },
    },
  })
  storeState.data.set('s-pred-curr', {
    identity: { formatVersion: curVer, createdAt: 4000, isSeeded: false },
    rows: {
      title: { ver: 1, seq: 1, val: 'Curr Title' },
    },
  })
  storeState.data.set('s-pred-newer', {
    identity: { formatVersion: curVer + 1, createdAt: 5000, isSeeded: false },
    rows: {
      title: { ver: 1, seq: 1, val: 'Newer Title' },
    },
  })

  const mix = ctx.sessionProjectionCache.cachedSnapshot(makeHeader('s-mix', curVer, 1000, { cwd: '/repo' }))
  const mixMoved = ctx.sessionProjectionCache.cachedSnapshot(makeHeader('s-mix', curVer, 1000, { cwd: '/other' }))
  const noneSnap = ctx.sessionProjectionCache.cachedSnapshot(makeHeader('s-pred-none', curVer, 3000))

  trace(c, 1, 'lowest_watermark_and_host_only_excluded', {
    mixAsOf: mix?.asOfSeq ?? -99,
    mixTitle: (mix?.values as Record<string, unknown> | undefined)?.title ?? '',
    mixCounter: (mix?.values as Record<string, unknown> | undefined)?.counter ?? -1,
    mixHasHostOnly: mix !== undefined && Object.prototype.hasOwnProperty.call(mix.values, 'hostOnly'),
    movedIsUndefined: mixMoved === undefined,
    noFmtSnapIsUndefined: noneSnap === undefined,
  })

  const oldPred = ctx.sessionProjectionCache.cachedPredecessorTitle(makeHeader('s-pred-old', curVer, 2000))
  const nonePred = ctx.sessionProjectionCache.cachedPredecessorTitle(makeHeader('s-pred-none', curVer, 3000))
  const currPred = ctx.sessionProjectionCache.cachedPredecessorTitle(makeHeader('s-pred-curr', curVer, 4000))
  const newerPred = ctx.sessionProjectionCache.cachedPredecessorTitle(makeHeader('s-pred-newer', curVer, 5000))
  const seededMismatch = ctx.sessionProjectionCache.cachedPredecessorTitle(makeHeader('s-pred-old', curVer, 2000, { isSeeded: true }))

  trace(c, 2, 'predecessor_title_guards', {
    oldAsOf: oldPred?.asOfSeq ?? -99,
    oldTitle: (oldPred?.values as Record<string, unknown> | undefined)?.title ?? '',
    oldHasCounter: oldPred !== undefined && Object.prototype.hasOwnProperty.call(oldPred.values, 'counter'),
    noneTitle: (nonePred?.values as Record<string, unknown> | undefined)?.title ?? '',
    currIsUndefined: currPred === undefined,
    newerIsUndefined: newerPred === undefined,
    seededMismatchIsUndefined: seededMismatch === undefined,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_hydrate_retry_and_cold_snapshot'
  const warns: string[] = []
  const ctx = new Context()
  const storeState: FakeStorageState = { data: new Map(), putCount: 0, failNextPut: false }
  ctx.provide('storageDomain', makeFakeStorageDomain(storeState) as never)
  ctx.logger.warn = (msg: unknown) => {
    warns.push(String(msg))
  }
  await ctx.plugin(SessionStore)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.sessionProjections.register({
    key: 'strictVal' as never,
    stateVersion: 1,
    stateSchema: nonnegNumSchema,
    init: () => 0,
    apply: (s: number, ev: SessionEvent) => ev.type === 'test/add' ? s + ((ev.data as { n: number }).n) : s,
    wire: {
      viewSchema: numSchema,
      view: (s: number) => s,
    },
  } as never)
  await ctx.plugin(SessionProjectionCache, { writeEveryEvents: 3, writeIntervalMs: 5000 })

  const sHyd = ctx.sessions.create(SessionId('s-hyd'))
  const curVer = sHyd.header.version
  storeState.data.set('s-hyd', {
    identity: {
      formatVersion: curVer,
      createdAt: sHyd.header.createdAt,
      isSeeded: false,
      inheritedEventCount: 0,
    },
    rows: {
      strictVal: { ver: 1, seq: 0, val: -99 },
    },
  })
  const hydSnap = ctx.sessionProjectionCache.hydratePrepared(sHyd, [makeAddEvent(0, 3), makeAddEvent(1, 4)])

  trace(c, 1, 'hydrate_prepared_retry_on_malformed_row', {
    hydAsOf: hydSnap.asOfSeq,
    hydVal: (hydSnap.values as Record<string, unknown>).strictVal,
  })

  storeState.data.set('s-cold', {
    identity: {
      formatVersion: curVer,
      createdAt: 7000,
      isSeeded: false,
      inheritedEventCount: 0,
    },
    rows: {
      strictVal: { ver: 1, seq: 0, val: 100 },
    },
  })
  const cold1 = ctx.sessionProjectionCache.coldSnapshot(
    makeHeader('s-cold', curVer, 7000),
    SessionLogOffset(0),
    [makeAddEvent(0, 3), makeAddEvent(1, 4)],
  )
  await settle()

  storeState.failNextPut = true
  const cold2 = ctx.sessionProjectionCache.coldSnapshot(
    makeHeader('s-cold2', curVer, 8000),
    SessionLogOffset(0),
    [makeAddEvent(0, 3), makeAddEvent(1, 4)],
  )
  await settle()
  const warnedCold = warns.some(w => w.includes('cold-read write-back') && w.includes('failed (cache stays stale)'))

  trace(c, 2, 'cold_snapshot_seed_and_fail_soft_writeback', {
    cold1Val: (cold1.values as Record<string, unknown>).strictVal,
    cold1AsOf: cold1.asOfSeq,
    cold2Val: (cold2.values as Record<string, unknown>).strictVal,
    warnedCold,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
