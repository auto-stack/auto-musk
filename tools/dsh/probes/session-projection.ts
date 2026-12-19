import { Context, FiberState } from '@deepseek-ai/cordis'
import { SessionLogOffset, SessionStore } from '@deepseek-ai/dsh-session'
import { SessionProjectionRegistry } from '@deepseek-ai/dsh-session-projection'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

function errMsg(fn: () => unknown): string {
  try {
    fn()
    return 'DID_NOT_THROW'
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 6; i += 1) {
    await Promise.resolve()
  }
}

function makeIntSchema(min?: number) {
  return {
    parse(v: unknown): number {
      if (typeof v !== 'number' || !Number.isFinite(v) || (min !== undefined && v < min)) {
        throw new Error(`bad int: ${String(v)}`)
      }
      return v
    },
  }
}

function makeObjCountSchema() {
  return {
    parse(v: unknown): { n: number; internal: number } {
      if (v === null || typeof v !== 'object' || Array.isArray(v)) {
        throw new Error('bad obj')
      }
      const o = v as Record<string, unknown>
      if (typeof o.n !== 'number' || typeof o.internal !== 'number') {
        throw new Error('bad obj fields')
      }
      return { n: o.n, internal: o.internal }
    },
  }
}

function makeCountDef(key: string, summary?: boolean, stateVersion = 1, throwOnTurn?: number) {
  const wire: {
    viewSchema: { parse(v: unknown): number }
    view(s: { n: number; internal: number }): number
    summary?: boolean
  } = {
    viewSchema: makeIntSchema(),
    view: (s) => s.n,
  }
  if (summary !== undefined) wire.summary = summary
  return {
    key,
    stateVersion,
    stateSchema: makeObjCountSchema(),
    init: (_header: unknown, inh: SessionLogOffset) => ({ n: Number(inh), internal: 0 }),
    apply: (s: { n: number; internal: number }, ev: { type: string; data?: { turn?: number } }) => {
      if (throwOnTurn !== undefined && ev.type === 'turn/start' && ev.data?.turn === throwOnTurn) {
        throw new Error('unit-boom')
      }
      if (ev.type === 'turn/start') {
        return { n: s.n + 1, internal: s.internal }
      }
      if (ev.type === 'step/start') {
        return { n: s.n, internal: s.internal + 1 }
      }
      return s
    },
    wire,
  }
}

function makeHostDef(key: string, stateVersion = 1) {
  return {
    key,
    stateVersion,
    stateSchema: makeObjCountSchema(),
    init: () => ({ n: 0, internal: 0 }),
    apply: (s: { n: number; internal: number }, ev: { type: string }) => {
      if (ev.type === 'turn/start') return { n: s.n + 1, internal: s.internal + 1 }
      return s
    },
  }
}

function makeCtxWithLogs() {
  const ctx = new Context()
  const warnings: string[] = []
  const errors: string[] = []
  const origWarn = ctx.logger.warn.bind(ctx.logger)
  const origError = ctx.logger.error.bind(ctx.logger)
  ctx.logger.warn = ((msg: unknown) => {
    warnings.push(String(msg))
    return undefined
  }) as typeof ctx.logger.warn
  ctx.logger.error = ((err: unknown) => {
    errors.push(err instanceof Error ? err.message : String(err))
    return undefined
  }) as typeof ctx.logger.error
  void origWarn
  void origError
  return { ctx, warnings, errors }
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_register_drive_snapshot_and_listeners'
  const { ctx } = makeCtxWithLogs()
  const store = new SessionStore(ctx)
  const reg = new SessionProjectionRegistry(ctx)
  const h1 = await reg.register(makeCountDef('alpha') as never)
  const s = store.create('p-1' as never)

  const cachedBefore = reg.cachedSnapshot(s)
  const emptySnap = reg.snapshot(s)
  const changed: string[] = []
  const evChanged: string[] = []
  const offC = reg.onChanged((_s, key, val, seq) => {
    changed.push(`${key}:${String(val)}@${String(seq)}`)
  })
  const offE = reg.onEventChanged((_s, changes, seq) => {
    evChanged.push(`${changes.map((x) => `${x.key}=${String(x.val)}`).join(',')}@${String(seq)}`)
  })

  s.append('turn/start', { turn: 1 })
  s.append('step/start', { turn: 1, step: 1 })
  const snapAfter = reg.snapshot(s)

  trace(c, 1, 'register_drive_and_listeners', {
    cachedBeforeSeq: cachedBefore?.asOfSeq ?? null,
    emptyAsOf: emptySnap.asOfSeq,
    emptyAlpha: (emptySnap.values as Record<string, unknown>).alpha,
    snapAsOf: snapAfter.asOfSeq,
    snapAlpha: (snapAfter.values as Record<string, unknown>).alpha,
    changed,
    evChanged,
    handleAlpha: (h1.stateOf(s) as { n: number }).n,
  })

  // Second unit throws on turn 2; eventListener must still receive alpha change.
  await reg.register(makeCountDef('boom', undefined, 1, 2) as never)
  const boomErr = errMsg(() => s.append('turn/start', { turn: 2 }))
  offC()
  offE()

  trace(c, 2, 'finally_delivery_on_throw', {
    boomErr,
    changedAfter: changed,
    evChangedAfter: evChanged,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_summary_keys_refcount_and_retained_handle'
  const { ctx, warnings } = makeCtxWithLogs()
  const store = new SessionStore(ctx)
  const reg = new SessionProjectionRegistry(ctx)
  const hA1 = await reg.register(makeCountDef('vis', true, 1) as never)
  const hA2 = await reg.register(makeCountDef('vis', true, 1) as never)
  const hNoSum = await reg.register(makeCountDef('detail', false, 1) as never)

  const sk1 = reg.summaryKeys()
  const sk2 = reg.summaryKeys()
  const sameSk = sk1 === sk2
  const verMismatchErr = await (reg.register(makeCountDef('vis', true, 2) as never).then(() => 'DID_NOT_THROW', (e: Error) => e.message))
  const sumMismatchErr = await (reg.register(makeCountDef('detail', true, 1) as never).then(() => 'DID_NOT_THROW', (e: Error) => e.message))

  const s = store.create('p-2' as never)
  s.append('turn/start', { turn: 1 })
  const sumSnap = reg.snapshot(s, sk1)
  const legacy1 = (reg.stateOf(s, 'vis') as { n: number }).n
  const legacy2 = (reg.stateOf(s, 'vis') as { n: number }).n

  trace(c, 1, 'summary_keys_and_refcount', {
    sameSk,
    skHasVis: sk1.has('vis' as never),
    skHasDetail: sk1.has('detail' as never),
    sumSnapKeys: Object.keys(sumSnap.values).sort(),
    verMismatchErr,
    sumMismatchErr,
    legacy1,
    legacy2,
    warnCount: warnings.length,
  })

  await hA1.dispose()
  const stillLiveAfterOne = reg.summaryKeys().has('vis' as never)
  const reader = hA2.readerFor(s)
  await hA2.dispose()
  const skAfterAll = reg.summaryKeys()
  const liveAfterAll = skAfterAll.has('vis' as never)
  s.append('turn/start', { turn: 2 })
  const retainedN = (reader() as { n: number }).n
  const legacyAfterRelease = reg.stateOf(s, 'vis')
  const cp = reg.checkpoint(s)
  await hNoSum.dispose()

  trace(c, 2, 'retained_handle_and_released_checkpoint', {
    stillLiveAfterOne,
    sameAfterRelease: sk1 === skAfterAll,
    liveAfterAll,
    retainedN,
    legacyAfterReleaseUndef: legacyAfterRelease === undefined,
    cpVisSeq: cp.vis?.seq ?? null,
    cpVisN: (cp.vis?.val as { n: number } | undefined)?.n ?? null,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_checkpoint_restore_floor_view_and_hydrate'
  const { ctx } = makeCtxWithLogs()
  const store = new SessionStore(ctx)
  const reg = new SessionProjectionRegistry(ctx)
  const emptyFloor = reg.restoreFloor({})
  await reg.register(makeCountDef('alpha', true, 1) as never)
  const s = store.create('p-3' as never)
  s.append('turn/start', { turn: 1 })
  s.append('turn/start', { turn: 2 })

  const cp = reg.checkpoint(s)
  ;(cp.alpha!.val as { n: number }).n = 999
  const liveAfterMut = (reg.snapshot(s).values as Record<string, number>).alpha
  const cpFresh = reg.checkpoint(s)

  const floorMatch = reg.restoreFloor(cpFresh)
  const floorMismatch = reg.restoreFloor({ alpha: { ver: 2, seq: 1, val: { n: 0, internal: 0 } } })
  const viewOk = reg.viewCheckpoint(cpFresh)
  const viewBad = reg.viewCheckpoint({ alpha: { ver: 1, seq: 1, val: { n: 'bad', internal: 0 } } })

  trace(c, 1, 'checkpoint_floor_and_view', {
    emptyFloorUndef: emptyFloor === undefined,
    liveAfterMut,
    floorMatch,
    floorMismatch,
    viewOkAlpha: (viewOk as Record<string, number>).alpha,
    viewBadHasAlpha: 'alpha' in viewBad,
  })

  const ev0 = s.eventAt(0 as never)!
  const ev1 = s.eventAt(1 as never)!
  const resFull = reg.restore({}, [ev0, ev1], SessionLogOffset(0), s.header, SessionLogOffset(0))
  const resSuffix = reg.restore(cpFresh, [ev1], SessionLogOffset(1), s.header, SessionLogOffset(0))
  const shrunkErr = errMsg(() => reg.restore({ alpha: { ver: 1, seq: 5, val: { n: 5, internal: 0 } } }, [ev1], SessionLogOffset(1), s.header, SessionLogOffset(0)))

  const sHyd = store.prepare('p-3-h' as never)
  const hSnap1 = reg.hydrate(sHyd, cpFresh, [ev1], SessionLogOffset(1))
  const hSnap2 = reg.hydrate(sHyd, {}, [ev1], SessionLogOffset(1))

  trace(c, 2, 'restore_and_hydrate', {
    fullAsOf: resFull.snapshot.asOfSeq,
    fullAlpha: (resFull.snapshot.values as Record<string, number>).alpha,
    suffixAsOf: resSuffix.snapshot.asOfSeq,
    suffixAlpha: (resSuffix.snapshot.values as Record<string, number>).alpha,
    shrunkErr,
    h1AsOf: hSnap1.asOfSeq,
    h1Alpha: (hSnap1.values as Record<string, number>).alpha,
    h2AsOf: hSnap2.asOfSeq,
    h2Alpha: (hSnap2.values as Record<string, number>).alpha,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_callable_promise_compat_and_fiber_unmount'
  const { ctx, errors } = makeCtxWithLogs()
  const store = new SessionStore(ctx)
  const reg = new SessionProjectionRegistry(ctx)

  const legacyRet = reg.register(makeCountDef('leg', true, 1) as never) as unknown as (() => Promise<void>) & { [Symbol.toStringTag]: string }
  const isFunc = typeof legacyRet === 'function'
  const tagVal = legacyRet[Symbol.toStringTag]
  const hLeg = await (legacyRet as unknown as Promise<{ stateOf(s: unknown): { n: number }; dispose(): Promise<void> }>)
  await legacyRet()
  const s = store.create('p-4' as never)
  s.append('turn/start', { turn: 1 })
  const afterCallDisp = hLeg.stateOf(s).n
  const hasKeyAfterCallDisp = reg.summaryKeys().has('leg' as never)

  const badReg = reg.register(makeCountDef('badver', true, -1) as never)
  await flushMicrotasks()
  await new Promise<void>((resolve) => setImmediate(resolve))
  const badLoggedCount = errors.length
  void badReg
  const floatVerErr = await (reg.register(makeCountDef('floatver', true, 1.5) as never).then(() => 'DID_NOT_THROW', (e: Error) => e.message))
  const infVerErr = await (reg.register(makeCountDef('infver', true, Number.POSITIVE_INFINITY) as never).then(() => 'DID_NOT_THROW', (e: Error) => e.message))

  trace(c, 1, 'callable_promise_and_legacy_reject', {
    isFunc,
    tagVal,
    afterCallDisp,
    hasKeyAfterCallDisp,
    badLoggedCount,
    floatVerErr,
    infVerErr,
  })

  const hHost = await reg.register(makeHostDef('hostOnly', 1) as never)
  const hSnap = reg.snapshot(s)
  const hCp = reg.checkpoint(s)
  const hostVal = (hHost.stateOf(s) as { n: number }).n

  const regEarly = reg.register(makeCountDef('early', true, 1) as never) as unknown as () => Promise<void>
  await regEarly()
  await flushMicrotasks()
  const earlyActive = reg.summaryKeys().has('early' as never)

  let unloadedErr = 'DID_NOT_THROW'
  const disposeChild = ctx.plugin({
    apply(childCtx: Context) {
      const p = reg.register.call(Object.assign(Object.create(reg), { ctx: childCtx }), makeCountDef('unloaded', true, 1) as never)
      void childCtx.fiber.dispose()
      p.then(
        () => { unloadedErr = 'DID_NOT_THROW' },
        (e: Error) => { unloadedErr = e.message },
      )
    },
  })
  void disposeChild
  void FiberState
  await flushMicrotasks()

  trace(c, 2, 'host_only_early_dispose_and_unload', {
    hostInSnapshot: 'hostOnly' in hSnap.values,
    hostInCheckpoint: 'hostOnly' in hCp,
    hostVal,
    earlyActive,
    unloadedRejected: unloadedErr !== 'DID_NOT_THROW',
  })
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
