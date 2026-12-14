import assert from 'node:assert/strict'
import {
  contain,
  intersection,
  difference,
  union,
  deduplicate,
  remove,
  makeArray,
} from './rc/vendor/cosmokit/src/array.ts'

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

function slotLabel(v: unknown, tagger: ReturnType<typeof makeTagger>): string {
  if (v === undefined) return 'undefined'
  if (v === null) return 'null'
  if (typeof v === 'boolean') return v ? 'bool:true' : 'bool:false'
  if (typeof v === 'number') {
    if (Number.isNaN(v)) return 'num:NaN'
    if (Object.is(v, -0)) return 'num:-0'
    return `int:${v}`
  }
  if (typeof v === 'string') return `str:${v}`
  if (typeof v === 'object') return tagger.tagOf(v)
  return typeof v
}

function encodeRawSlots(arr: readonly unknown[], tagger: ReturnType<typeof makeTagger>): string[] {
  const out: string[] = []
  for (let i = 0; i < arr.length; i += 1) {
    if (!Object.prototype.hasOwnProperty.call(arr, i)) {
      out.push('hole')
    } else {
      out.push(slotLabel(arr[i], tagger))
    }
  }
  return out
}

function encodeDense(arr: readonly unknown[], tagger: ReturnType<typeof makeTagger>): string[] {
  const out: string[] = []
  for (let i = 0; i < arr.length; i += 1) {
    out.push(slotLabel(arr[i], tagger))
  }
  return out
}

function runCase1() {
  const c = 'case_1_v01_set_ops_order_duplicates_and_refs'
  const tagger = makeTagger()
  const left = [3, 1, 1, 2]
  const right = [1, 3]

  const cRes = contain(left, right)
  const iRes = intersection(left, right)
  const dRes = difference(left, right)
  const uRes = union(left, right)
  const dedupRes = deduplicate(left)

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'basic_order_and_dups',
        contain: cRes,
        inter: encodeDense(iRes, tagger),
        diff: encodeDense(dRes, tagger),
        union: encodeDense(uRes, tagger),
        dedup: encodeDense(dedupRes, tagger),
        left_empty_contain: contain([], [1]),
        contain_empty_right: contain([], []),
        diff_empty_left: encodeDense(difference([], [1]), tagger),
        union_empty: encodeDense(union([], []), tagger),
      }),
  )

  const objA = { x: 1 }
  const objB = { x: 1 }
  const tA = tagger.tagOf(objA)
  const tB = tagger.tagOf(objB)
  const refArr = [objA, objA]
  const uObj = union([objA], [objB])
  const dObj = deduplicate(refArr)

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 2,
        op: 'object_identity',
        contain_same: contain([objA], [objA]),
        contain_equal_shape: contain([objA], [objB]),
        inter_obj: encodeDense(intersection([objA, objB], [objA]), tagger),
        diff_obj: encodeDense(difference([objA, objB], [objA]), tagger),
        union_obj_len: uObj.length,
        union_objs: encodeDense(uObj, tagger),
        dedup_obj_len: dObj.length,
        dedup_obj0_same_a: tagger.tagOf(dObj[0]) === tA,
        distinct_tags: tA !== tB,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function runCase2() {
  const c = 'case_2_v02_nan_neg_zero_and_type_distinction'
  const tagger = makeTagger()
  const a = [Number.NaN, 1, 1]

  const containNan = contain(a, [Number.NaN])
  const removeNan = remove(a, Number.NaN)
  const unionNegZero = union([-0], [0])
  const unionZeroFirst = union([0], [-0])
  const dedupNegZero = deduplicate([-0, 0])
  const containNegZero = contain([-0], [0])

  const mixedLeft = [1, false, '']
  const mixedRight = ['1', 0, undefined]

  const obj1 = { k: 1 }
  const obj2 = { k: 1 }
  const tag1 = tagger.tagOf(obj1)
  const tag2 = tagger.tagOf(obj2)
  const v02Vec = [Number.NaN, Number.NaN, -0, 0, false, 1, '1', obj1, obj1, obj2]
  const v02Dedup = deduplicate(v02Vec)
  const v02Union = union(v02Vec, [0, Number.NaN, obj2, 'extra'])

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'nan_neg_zero_and_strict_types',
        contain_nan: containNan,
        remove_nan: removeNan,
        a_after_remove_nan: encodeDense(a, tagger),
        union_neg_zero_first: encodeDense(unionNegZero, tagger),
        union_pos_zero_first: encodeDense(unionZeroFirst, tagger),
        dedup_neg_zero: encodeDense(dedupNegZero, tagger),
        contain_neg_zero_with_pos: containNegZero,
        inter_1_vs_str1: encodeDense(intersection([1, false, 0], ['1', 0]), tagger),
        contain_false_vs_0: contain([0], [false]),
        mixed_diff: encodeDense(difference(mixedLeft, mixedRight), tagger),
        v02_dedup: encodeDense(v02Dedup, tagger),
        v02_union: encodeDense(v02Union, tagger),
        v02_obj_identity: tagger.tagOf(v02Dedup[5]) === tag1 && tagger.tagOf(v02Dedup[6]) === tag2 && tag1 !== tag2,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function runCase3() {
  const c = 'case_3_v03_sparse_holes_in_place_remove_and_frozen'
  const tagger = makeTagger()
  const sparse1 = new Array(1)
  const undef1 = [undefined]
  const holeAndTen = [10, undefined, 10, 20]
  delete holeAndTen[1]

  const cSparseR = contain(undef1, sparse1)
  const cSparseL = contain(sparse1, undef1)
  const iSparseL = intersection(sparse1, undef1)
  const iSparseR = intersection(undef1, sparse1)
  const dSparseL = difference(sparse1, ['x'])
  const dSparseR = difference(undef1, sparse1)
  const uSparse = union(sparse1, ['x'])
  const dedupSparse = deduplicate(sparse1)
  const remSparse = remove(new Array(1), undefined)
  const remUndef = remove([undefined], undefined)

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'sparse_vs_undefined',
        c_sparse_r: cSparseR,
        c_sparse_l: cSparseL,
        i_sparse_l: encodeDense(iSparseL, tagger),
        i_sparse_r: encodeDense(iSparseR, tagger),
        d_sparse_l: encodeDense(dSparseL, tagger),
        d_sparse_r: encodeDense(dSparseR, tagger),
        u_sparse: encodeDense(uSparse, tagger),
        dedup_sparse: encodeDense(dedupSparse, tagger),
        rem_sparse: remSparse,
        rem_undef: remUndef,
      }),
  )

  const alias = holeAndTen
  const removedFirst10 = remove(alias, 10)
  const hasSlot3After = Object.prototype.hasOwnProperty.call(holeAndTen, 3)

  const frozenHit = Object.freeze([1, 2])
  let frozenThrew = false
  try {
    remove(frozenHit as number[], 1)
  } catch {
    frozenThrew = true
  }
  const frozenMiss = remove(Object.freeze([1, 2]) as number[], 99)
  const nullRem = remove(null as unknown as number[], 1)
  const undefRem = remove(undefined as unknown as number[], 1)

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 2,
        op: 'in_place_remove_and_frozen',
        same_alias: alias === holeAndTen,
        removed_first_10: removedFirst10,
        len_after: holeAndTen.length,
        raw_after: encodeRawSlots(holeAndTen, tagger),
        has_slot_3_after: hasSlot3After,
        frozen_hit_threw: frozenThrew,
        frozen_miss_ret: frozenMiss,
        null_rem: nullRem,
        undef_rem: undefRem,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function runCase4() {
  const c = 'case_4_v04_make_array_identity_and_nullish'
  const tagger = makeTagger()
  const srcArr = [4, 5]
  const srcTag = tagger.tagOf(srcArr)

  const rArr = makeArray(srcArr)
  const rZero = makeArray(0)
  const rFalse = makeArray(false)
  const rEmptyStr = makeArray('')
  const rNull = makeArray(null)
  const rUndef = makeArray(undefined)
  assert.notEqual(rNull, rUndef)

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'make_array_all_shapes',
        same_arr_ref: tagger.tagOf(rArr) === srcTag,
        r_arr: encodeDense(rArr, tagger),
        r_zero: encodeDense(rZero, tagger),
        r_false: encodeDense(rFalse, tagger),
        r_empty_str: encodeDense(rEmptyStr, tagger),
        r_null: encodeDense(rNull, tagger),
        r_undef: encodeDense(rUndef, tagger),
        null_undef_distinct: tagger.tagOf(rNull) !== tagger.tagOf(rUndef),
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

runCase1()
runCase2()
runCase3()
runCase4()
console.log('ALL_SPEC_PASS|4')
