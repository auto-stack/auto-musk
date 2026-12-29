import {
  createSnapshotStore,
  defineStore,
  notifySubscribers,
  shallowEqual,
} from './rc/packages/client/store/src/index.ts'

function emit(cid: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: cid, step, op, ...fields })}`)
}

async function case1(): Promise<void> {
  const cid = 'case_1_snapshot_store_update_and_sync'
  const store = createSnapshotStore({ a: { n: 1 }, b: { list: ['x'] } })
  const before = store.getSnapshot()
  const seen: number[] = []
  const off = store.subscribe(() => { seen.push(store.getSnapshot().a.n) })
  store.update((d) => { d.a.n = 2 })
  const after = store.getSnapshot()
  store.update((d) => { d.a.n = 3 })
  off()
  store.update((d) => { d.a.n = 4 })
  emit(cid, 1, 'update_and_sync_subscribe', {
    changedRef: after !== before,
    afterA: after.a.n,
    preservedB: after.b === before.b,
    seen,
    finalA: store.getSnapshot().a.n,
  })

  const errors: Array<{ msg: string; err: string }> = []
  const origErr = console.error
  console.error = (msg: unknown, err: unknown) => {
    errors.push({ msg: String(msg), err: err instanceof Error ? err.message : String(err) })
  }
  const called: string[] = []
  try {
    notifySubscribers([
      () => { called.push('first') },
      () => { throw new Error('boom') },
      () => { called.push('third') },
    ], '[test-label]')
  } finally {
    console.error = origErr
  }
  emit(cid, 2, 'notify_fault_isolation', {
    called,
    errorCount: errors.length,
    errorMsg: errors[0]?.msg ?? '',
    errorDetail: errors[0]?.err ?? '',
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_raf_batch_and_dev_freeze'
  const frames: Array<() => void> = []
  const origRaf = globalThis.requestAnimationFrame
  ;(globalThis as unknown as { requestAnimationFrame: (cb: () => void) => number }).requestAnimationFrame = (cb) => {
    frames.push(cb)
    return frames.length
  }
  let rafFired = 0
  let unsubFired = 0
  let microFired = 0
  try {
    const store = createSnapshotStore({ a: { n: 1 }, b: { list: ['x'] } }, { flush: 'raf' })
    store.subscribe(() => { rafFired += 1 })
    const offTemp = store.subscribe(() => { unsubFired += 1 })
    store.update((d) => { d.a.n = 2 })
    store.update((d) => { d.a.n = 3 })
    store.update((d) => { d.b.list.push('y') })
    offTemp()
    const beforeFlush = rafFired
    const frameCount = frames.length
    frames.shift()!()
    const afterFlush = rafFired
    const snap = store.getSnapshot()
    emit(cid, 1, 'raf_batching', {
      beforeFlush,
      frameCount,
      afterFlush,
      unsubFired,
      n: snap.a.n,
      list: snap.b.list,
    })
  } finally {
    ;(globalThis as unknown as { requestAnimationFrame: typeof origRaf }).requestAnimationFrame = origRaf
  }

  // Microtask fallback + devFreeze / production bypass
  const mtStore = createSnapshotStore({ a: { n: 1 } }, { flush: 'raf' })
  mtStore.subscribe(() => { microFired += 1 })
  mtStore.update((d) => { d.a.n = 5 })
  await Promise.resolve()

  class OpaqueHandle {
    readonly value = { n: 1 }
  }
  const handle = new OpaqueHandle()
  const fStore = createSnapshotStore<{ a: { n: number }; handle: OpaqueHandle }>({ a: { n: 1 }, handle })
  fStore.update((d) => { d.a.n = 2 })
  const updSnap = fStore.getSnapshot()
  const setNext = { a: { n: 10 }, handle }
  fStore.set(setNext)
  const setSnap = fStore.getSnapshot()

  const prevEnv = process.env['NODE_ENV']
  process.env['NODE_ENV'] = 'production'
  const prodNext = { a: { n: 1 }, handle }
  try {
    const pStore = createSnapshotStore({ a: { n: 1 }, handle })
    pStore.set(prodNext)
  } finally {
    if (prevEnv === undefined) delete process.env['NODE_ENV']
    else process.env['NODE_ENV'] = prevEnv
  }
  emit(cid, 2, 'microtask_and_dev_freeze', {
    microFired,
    microN: mtStore.getSnapshot().a.n,
    updFrozenRoot: Object.isFrozen(updSnap),
    updFrozenA: Object.isFrozen(updSnap.a),
    setFrozenRoot: Object.isFrozen(setSnap),
    setFrozenA: Object.isFrozen(setSnap.a),
    opaqueFrozen: Object.isFrozen(setSnap.handle),
    prodFrozenRoot: Object.isFrozen(prodNext),
    prodFrozenA: Object.isFrozen(prodNext.a),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_persistence_and_error_isolation'
  const backing = new Map<string, string>()
  const errors: Array<{ msg: string; err: string }> = []
  const origErr = console.error
  const origStorage = (globalThis as unknown as { localStorage?: unknown }).localStorage
  console.error = (msg: unknown, err: unknown) => {
    errors.push({ msg: String(msg), err: err instanceof Error ? err.message : String(err) })
  }
  try {
    ;(globalThis as unknown as { localStorage: unknown }).localStorage = {
      getItem: (k: string) => backing.get(k) ?? null,
      setItem: (k: string, v: string) => { backing.set(k, v) },
      removeItem: (k: string) => { backing.delete(k) },
    }
    const objStore = createSnapshotStore({ a: { n: 1 } }, { persist: { name: 'spec-obj' } })
    objStore.update((d) => { d.a.n = 42 })
    const revivedObj = createSnapshotStore({ a: { n: 1 } }, { persist: { name: 'spec-obj' } })

    const primStore = createSnapshotStore<string>('', { persist: { name: 'spec-prim' } })
    primStore.set('hello')
    const revivedPrim = createSnapshotStore<string>('', { persist: { name: 'spec-prim' } })
    emit(cid, 1, 'persist_and_rehydrate', {
      hasObjKey: backing.has('spec-obj'),
      revivedN: revivedObj.getSnapshot().a.n,
      revivedPrim: revivedPrim.getSnapshot(),
      primIsStr: typeof revivedPrim.getSnapshot() === 'string',
    })

    // Rehydration error
    ;(globalThis as unknown as { localStorage: unknown }).localStorage = {
      getItem: () => { throw new Error('read-boom') },
      setItem: () => {},
      removeItem: () => {},
    }
    const badRead = createSnapshotStore({ a: { n: 7 } }, { persist: { name: 'spec-bad-read' } })
    const readErrMsg = errors[0]?.msg ?? ''
    const readErrDetail = errors[0]?.err ?? ''

    // Write error
    ;(globalThis as unknown as { localStorage: unknown }).localStorage = {
      getItem: () => null,
      setItem: () => { throw new Error('write-boom') },
      removeItem: () => {},
    }
    const badWrite = createSnapshotStore({ a: { n: 1 } }, { persist: { name: 'spec-bad-write' } })
    badWrite.update((d) => { d.a.n = 9 })
    const writeErrMsg = errors[1]?.msg ?? ''
    const writeErrDetail = errors[1]?.err ?? ''

    // Absent localStorage
    delete (globalThis as unknown as { localStorage?: unknown }).localStorage
    const noStor = createSnapshotStore({ a: { n: 3 } }, { persist: { name: 'spec-none' } })
    noStor.update((d) => { d.a.n = 4 })

    emit(cid, 2, 'persistence_errors_and_absent', {
      badReadN: badRead.getSnapshot().a.n,
      readErrMsg,
      readErrDetail,
      badWriteN: badWrite.getSnapshot().a.n,
      writeErrMsg,
      writeErrDetail,
      noStorN: noStor.getSnapshot().a.n,
      totalErrors: errors.length,
    })
  } finally {
    console.error = origErr
    if (origStorage === undefined) delete (globalThis as unknown as { localStorage?: unknown }).localStorage
    else (globalThis as unknown as { localStorage: unknown }).localStorage = origStorage
  }
  console.log(`CASE_PASS|${cid}`)
}

async function case4(): Promise<void> {
  const cid = 'case_4_define_store_and_shallow_equal'
  const backing = new Map<string, string>()
  const origStorage = (globalThis as unknown as { localStorage?: unknown }).localStorage
  try {
    ;(globalThis as unknown as { localStorage: unknown }).localStorage = {
      getItem: (k: string) => backing.get(k) ?? null,
      setItem: (k: string, v: string) => { backing.set(k, v) },
      removeItem: (k: string) => { backing.delete(k) },
    }
    const handle = defineStore({
      init: () => ({ selection: null as string | null, draft: '' }),
      persist: 'spec.chat',
      actions: {
        select: (d, target: string) => { d.selection = target },
        setDraft: (d, text: string) => { d.draft = text },
      },
    })
    const s1 = handle.create('s1')
    const s2 = handle.create('s2')
    const root = handle.create()
    const before = s1.getSnapshot()
    s1.actions.setDraft('one')
    const after = s1.getSnapshot()
    s2.actions.setDraft('two')
    root.actions.setDraft('root')
    const revivedS1 = handle.create('s1').store.getSnapshot().draft
    s1.clearPersisted()

    // Non-fatal clearPersisted error
    ;(globalThis as unknown as { localStorage: unknown }).localStorage = {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => { throw new Error('quota') },
    }
    let threwClear = false
    try {
      handle.create('s1').clearPersisted()
    } catch {
      threwClear = true
    }

    emit(cid, 1, 'define_store_and_scope_persist', {
      preservedSelection: after.selection === before.selection,
      s1Draft: after.draft,
      s2Draft: s2.getSnapshot().draft,
      rootDraft: root.getSnapshot().draft,
      revivedS1,
      hasS1AfterClear: backing.has('spec.chat.s1'),
      hasS2AfterClear: backing.has('spec.chat.s2'),
      hasRootAfterClear: backing.has('spec.chat'),
      threwClear,
    })
  } finally {
    if (origStorage === undefined) delete (globalThis as unknown as { localStorage?: unknown }).localStorage
    else (globalThis as unknown as { localStorage: unknown }).localStorage = origStorage
  }

  // Regression coverage for frozen arrays, read->replace->double-write, and structural array ops + sort
  const regStore = createSnapshotStore({
    a: { n: 1, m: 1 },
    items: [{ n: 1 }],
    nums: [3, 1, 2],
  })
  regStore.update((d) => {
    void d.a
    d.a = { n: 10, m: 1 }
    d.a.n = 20
    d.a.m = 99
    d.items[0]!.n = 2
    d.items.unshift({ n: 0 })
    d.nums.sort((x, y) => x - y)
  })
  const regSnap = regStore.getSnapshot()
  const otherStore = createSnapshotStore([3, 4])
  const emptyArrStore = createSnapshotStore<number[]>([])
  const fArr12Store = createSnapshotStore([1, 2])
  fArr12Store.set([1, 2])
  otherStore.set([3, 4])
  emptyArrStore.set([])
  const frozen12 = fArr12Store.getSnapshot()
  const frozen34 = otherStore.getSnapshot()
  const frozenEmpty = emptyArrStore.getSnapshot()

  const leaf = { deep: 1 }
  emit(cid, 2, 'shallow_equal_cases', {
    sameObj: shallowEqual({ x: 1, y: leaf }, { x: 1, y: leaf }),
    diffNested: shallowEqual({ x: 1, y: { deep: 1 } }, { x: 1, y: { deep: 1 } }),
    sameArr: shallowEqual([1, 2], [1, 2]),
    diffArr: shallowEqual([1, 2], [2, 1]),
    arrVsObj: shallowEqual([1], { 0: 1 }),
    nanEq: shallowEqual(Number.NaN, Number.NaN),
    zeroNegZero: shallowEqual(0, -0),
    nullEq: shallowEqual(null, null),
    nullVsObj: shallowEqual(null, {}),
    frozenArrDiff: shallowEqual(frozen12, frozen34),
    frozenArrVsEmpty: shallowEqual(frozen12, frozenEmpty),
    frozenArrVsObj: shallowEqual(frozen12, {}),
    frozenArrVsMut: shallowEqual(frozen12, [1, 2]),
    replacedA: regSnap.a,
    unshiftedItems: regSnap.items,
    sortedNums: regSnap.nums,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
