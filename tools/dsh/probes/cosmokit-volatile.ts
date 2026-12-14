import assert from 'node:assert/strict'
import {
  createVolatile,
  isVolatile,
  volatileEntries,
  updateVolatile,
} from './rc/vendor/cosmokit/src/volatile.ts'

const WRITE_SYM = Symbol.for('cosmokit.volatile.write')

function makeTagger() {
  const seen: unknown[] = []
  return {
    tagOf(obj: unknown): string {
      for (let i = 0; i < seen.length; i += 1) {
        if (seen[i] === obj) return `obj#${i}`
      }
      const id = seen.length
      seen.push(obj)
      return `obj#${id}`
    },
  }
}

function formatErr(err: unknown): string {
  if (err instanceof TypeError) return `TypeError: ${err.message}`
  if (err instanceof Error) return `${err.name}: ${err.message}`
  return String(err)
}

function runCase1() {
  const c = 'case_1_v01_shared_containers_cycles_and_root'
  const tagger = makeTagger()
  const ref = createVolatile({ nested: 'value' })
  const refTag = tagger.tagOf(ref)
  const shared = Object.assign(Object.create(null), { live: ref }) as Record<string, unknown>
  const config: Record<string, unknown> = {
    list: [shared, shared],
    opaque: new URL('https://example.com'),
    plain: 'value',
  }
  config.self = config

  const entries = volatileEntries(config)
  const paths = entries.map((e) => e.path)
  const refs = entries.map((e) => tagger.tagOf(e.ref))
  assert.equal(entries.length, 2)
  assert.equal(entries[0].ref, entries[1].ref)

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'volatile_entries_shared_container',
        len: entries.length,
        paths,
        refs,
        same_ref: entries[0].ref === entries[1].ref && refs[0] === refTag,
        nested_val: (entries[0].ref.get() as { nested: string }).nested,
      }),
  )

  const rootEntries = volatileEntries(ref)
  const primEntries = volatileEntries('plain')
  const opaqueEntries = volatileEntries(new URL('https://example.com'))
  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 2,
        op: 'volatile_entries_root_and_ignored',
        root_len: rootEntries.length,
        root_path: rootEntries[0].path,
        root_same: rootEntries[0].ref === ref,
        prim_len: primEntries.length,
        opaque_len: opaqueEntries.length,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function runCase2() {
  const c = 'case_2_v02_snapshot_deep_copy_freeze_and_shared_subtrees'
  const meta = Object.assign(Object.create(null), { count: 2 }) as { count: number }
  const input: Record<string, unknown> = {
    items: [1, { name: 'init' }],
    meta,
    opt: undefined,
    flag: false,
    zero: 0,
  }
  const ref = createVolatile(input)

  // Mutate original input after snapshot; original remains writable while snapshot stays unchanged.
  ;(input.items as unknown[])[0] = 99
  ;((input.items as unknown[])[1] as { name: string }).name = 'mutated'
  meta.count = 77
  input.extra = 'added'

  const snap = ref.get() as {
    items: [number, { name: string }]
    meta: { count: number }
    opt: unknown
    flag: boolean
    zero: number
    extra?: unknown
  }

  let rootWriteBlocked = false
  try {
    ;(snap as Record<string, unknown>).opt = 'changed'
  } catch {
    rootWriteBlocked = true
  }
  let arrWriteBlocked = false
  try {
    snap.items[0] = 555
  } catch {
    arrWriteBlocked = true
  }
  let nestedWriteBlocked = false
  try {
    snap.meta.count = 888
  } catch {
    nestedWriteBlocked = true
  }

  const spSnap = createVolatile([, 1]).get() as unknown[]
  let spWriteBlocked = false
  try {
    spSnap[0] = 9
  } catch {
    spWriteBlocked = true
  }
  const udSnap = createVolatile([undefined, 1]).get() as unknown[]

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'snapshot_deep_copy_and_freeze',
        snap_item0: snap.items[0],
        snap_item1_name: snap.items[1].name,
        snap_meta_count: snap.meta.count,
        opt_undef: snap.opt === undefined,
        flag: snap.flag,
        zero: snap.zero,
        has_extra: Object.hasOwn(snap, 'extra'),
        root_frozen: Object.isFrozen(snap),
        arr_frozen: Object.isFrozen(snap.items),
        nested_frozen: Object.isFrozen(snap.items[1]) && Object.isFrozen(snap.meta),
        root_write_blocked: rootWriteBlocked,
        arr_write_blocked: arrWriteBlocked,
        nested_write_blocked: nestedWriteBlocked,
        sparse_len: spSnap.length,
        sparse_has0: 0 in spSnap,
        sparse_has1: 1 in spSnap,
        sparse_keys: Object.keys(spSnap),
        sparse_frozen: Object.isFrozen(spSnap),
        sparse_write_blocked: spWriteBlocked,
        undef_has0: 0 in udSnap,
        undef_keys: Object.keys(udSnap),
        input_item0: (input.items as unknown[])[0],
        input_meta_count: meta.count,
      }),
  )

  // Sibling shared subtrees (DAG, non-ancestor-cycle) must succeed.
  const leaf = { tag: 'leaf' }
  const dag = { a: leaf, b: leaf }
  const dagRef = createVolatile(dag)
  leaf.tag = 'after'
  const dagSnap = dagRef.get() as { a: { tag: string }; b: { tag: string } }
  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 2,
        op: 'snapshot_shared_sibling_dag',
        a_tag: dagSnap.a.tag,
        b_tag: dagSnap.b.tag,
        a_frozen: Object.isFrozen(dagSnap.a),
        b_frozen: Object.isFrozen(dagSnap.b),
        leaf_tag_mutated: leaf.tag,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function runCase3() {
  const c = 'case_3_v02_snapshot_rejections_exact_errors'

  let errFn = ''
  try {
    createVolatile({ fn: () => 1 })
  } catch (e) {
    errFn = formatErr(e)
  }

  let errObjCycle = ''
  try {
    const cyc: Record<string, unknown> = {}
    cyc.self = cyc
    createVolatile(cyc)
  } catch (e) {
    errObjCycle = formatErr(e)
  }

  let errArrCycle = ''
  try {
    const arr: unknown[] = []
    arr.push(arr)
    createVolatile(arr)
  } catch (e) {
    errArrCycle = formatErr(e)
  }

  let errDate = ''
  try {
    createVolatile({ when: new Date(0) })
  } catch (e) {
    errDate = formatErr(e)
  }

  class CustomBox {
    x = 1
  }
  let errCustom = ''
  try {
    createVolatile({ box: new CustomBox() })
  } catch (e) {
    errCustom = formatErr(e)
  }

  let errNestedVol = ''
  try {
    createVolatile({ inner: createVolatile(1) })
  } catch (e) {
    errNestedVol = formatErr(e)
  }

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'snapshot_rejections',
        err_fn: errFn,
        err_obj_cycle: errObjCycle,
        err_arr_cycle: errArrCycle,
        err_date: errDate,
        err_custom: errCustom,
        err_nested_vol: errNestedVol,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function runCase4() {
  const c = 'case_4_v03_update_identity_old_snapshot_and_rejected_candidate'
  const tagger = makeTagger()
  const target = createVolatile({ count: 1, tag: 'v1' })
  const targetTag0 = tagger.tagOf(target)
  const oldSnap = target.get() as { count: number; tag: string }
  const oldSnapTag = tagger.tagOf(oldSnap)

  const src = createVolatile({ count: 2, tag: 'v2' })
  updateVolatile(target, src)

  const snapA = target.get() as { count: number; tag: string }
  const snapB = target.get() as { count: number; tag: string }
  const snapATag = tagger.tagOf(snapA)

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'update_commits_and_keeps_identity',
        same_target_ref: tagger.tagOf(target) === targetTag0,
        old_count: oldSnap.count,
        old_tag: oldSnap.tag,
        old_still_distinct: snapATag !== oldSnapTag,
        new_count: snapA.count,
        new_tag: snapA.tag,
        twice_get_same_snap: tagger.tagOf(snapB) === snapATag,
      }),
  )

  const srcNext = createVolatile({ count: 3, tag: 'v3' })
  updateVolatile(src, srcNext)
  const afterSrcUpdate = target.get() as { count: number; tag: string }

  let candidateCommitted = false
  try {
    const badSrc = createVolatile({ bad: () => 0 })
    updateVolatile(target, badSrc)
    candidateCommitted = true
  } catch {
    candidateCommitted = false
  }
  const afterFailedCandidate = target.get() as { count: number; tag: string }

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 2,
        op: 'source_isolation_and_failed_candidate',
        src_count: (src.get() as { count: number }).count,
        target_after_src_update: afterSrcUpdate.count,
        candidate_committed: candidateCommitted,
        target_after_fail_count: afterFailedCandidate.count,
        target_after_fail_tag: afterFailedCandidate.tag,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function runCase5() {
  const c = 'case_5_v03_cross_module_protocol_and_spoof_rejection'
  const tagger = makeTagger()
  const ref = createVolatile(10)

  let foreignCurrent: unknown = { v: 1 }
  const foreign = Object.freeze({
    get: () => foreignCurrent,
    [WRITE_SYM]: (v: unknown) => {
      foreignCurrent = v
    },
  })
  const foreignTag = tagger.tagOf(foreign)
  const spoof = { 'cosmokit.volatile.write': () => {} }

  const entries = volatileEntries([foreign, spoof])
  const src2 = createVolatile({ v: 99 })
  updateVolatile(foreign, src2)
  const foreignSnap = (foreign as { get: () => { v: number } }).get()

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'cross_module_and_spoof',
        is_vol_ref: isVolatile(ref),
        is_vol_foreign: isVolatile(foreign),
        is_vol_spoof: isVolatile(spoof),
        is_vol_null: isVolatile(null),
        is_vol_undef: isVolatile(undefined),
        is_vol_num: isVolatile(123),
        is_vol_str: isVolatile('cosmokit.volatile.write'),
        list_entries_len: entries.length,
        list_entry0_path: entries[0].path,
        list_entry0_same_foreign: tagger.tagOf(entries[0].ref) === foreignTag,
        foreign_after_v: foreignSnap.v,
        foreign_same_ref: tagger.tagOf(foreign) === foreignTag,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

runCase1()
runCase2()
runCase3()
runCase4()
runCase5()
console.log('ALL_SPEC_PASS|5')
