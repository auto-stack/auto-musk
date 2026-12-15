import assert from 'node:assert/strict'
import Schema from '@deepseek-ai/schemastery'

function trace(caseName: string, step: number, op: string, payload: Record<string, unknown>) {
  console.log('TRACE|' + JSON.stringify({ case: caseName, step, op, ...payload }))
}

function casePass(caseName: string) {
  console.log('CASE_PASS|' + caseName)
}

function captureErr(fn: () => unknown) {
  try {
    const value = fn()
    return { ok: true, value, name: null, message: null, is_ve: false }
  } catch (e: any) {
    return {
      ok: false,
      value: null,
      name: typeof e?.name === 'string' ? e.name : null,
      message: typeof e?.message === 'string' ? e.message : String(e),
      is_ve: Schema.ValidationError.is(e),
    }
  }
}

function runCase1() {
  const c = 'case_1_v01_array_dict_tuple_and_in_place_set_push'

  // Step 1: array min-skip when inner has default, max still applies, sparse holes
  const sArrPlain = Schema.array(Schema.string()).min(2)
  const sArrDef = Schema.array(Schema.string().default('x')).min(2).max(1)
  const plainEmptyErr = captureErr(() => sArrPlain([]))
  const defEmptyOk = sArrDef([])
  const defMaxErr = captureErr(() => sArrDef(['a', 'b']))

  const sp: any[] = []
  sp.length = 3
  sp[1] = 'ok'
  const spRes = Schema.array(Schema.string().required())(sp)

  trace(c, 1, 'array_min_skip_and_sparse_holes', {
    plain_empty_msg: plainEmptyErr.message,
    def_empty_ok: defEmptyOk,
    def_max_msg: defMaxErr.message,
    sp_len: spRes.length,
    sp_has_0: 0 in spRes,
    sp_has_1: 1 in spRes,
    sp_has_2: 2 in spRes,
    sp_1: spRes[1],
  })

  // Step 2: dict key resolve, strict skip, key rename + writeback + delete, conflict
  const sDictStrict = Schema.dict(Schema.number(), Schema.string().pattern(/^[a-z]+$/))
  const dInBad = { good: 1, BAD: 2 }
  const dictNonStrictErr = captureErr(() => Schema.resolve(dInBad, sDictStrict, {}, false))
  const dictStrictOk = Schema.resolve({ good: 1, BAD: 2 }, sDictStrict, {}, true)

  const upperKey = Schema.transform(Schema.string(), (k) => k.toUpperCase())
  const sDictRename = Schema.dict(Schema.number().default(10), upperKey)
  const renameIn: Record<string, any> = { a: undefined, b: 2 }
  const renameRes = sDictRename(renameIn)

  // Key conflict: both 'a' (renames to 'A') and 'A' already exist
  const conflictIn: Record<string, any> = { a: 1, A: 2 }
  const conflictRes = sDictRename(conflictIn)

  trace(c, 2, 'dict_strict_rename_and_conflict', {
    non_strict_msg: dictNonStrictErr.message,
    strict_val: dictStrictOk[0],
    rename_res: renameRes,
    rename_in_after: renameIn,
    rename_has_old_a: 'a' in renameIn,
    rename_has_new_A: 'A' in renameIn,
    conflict_res: conflictRes,
    conflict_in_after: conflictIn,
  })

  // Step 3: tuple strict vs non-strict tail, short tuple with default writeback
  const sTuple = Schema.tuple([Schema.string(), Schema.number()])
  const tLong = ['x', 1, 'tail1', 'tail2']
  const tNonStrict = Schema.resolve(tLong, sTuple, {}, false)
  const tStrict = Schema.resolve(['x', 1, 'tail1', 'tail2'], sTuple, {}, true)

  const sTupleDef = Schema.tuple([Schema.string(), Schema.number().default(9)])
  const tShortIn: any[] = ['x']
  const tShortOut = sTupleDef(tShortIn)

  trace(c, 3, 'tuple_strict_tail_and_writeback', {
    non_strict_val: tNonStrict[0],
    strict_val: tStrict[0],
    short_out: tShortOut,
    short_in_len: tShortIn.length,
    short_in_1: tShortIn[1],
  })

  // Step 4: set / push in-place mutation + formatters
  const sObj = Schema.object({ a: Schema.string().required() })
  const sObjAfter = sObj.set('b', Schema.number())
  const sUnion = Schema.union([Schema.string()])
  const sUnionAfter = sUnion.push(Schema.number())

  trace(c, 4, 'in_place_set_push_and_formatters', {
    obj_same_ref: sObjAfter === sObj,
    obj_same_uid: sObjAfter.uid === sObj.uid,
    obj_str: sObj.toString(),
    empty_obj_str: Schema.object({}).toString(),
    union_same_ref: sUnionAfter === sUnion,
    union_same_uid: sUnionAfter.uid === sUnion.uid,
    union_str: sUnion.toString(),
    union_inline_str: sUnion.toString(true),
    arr_union_str: Schema.array(sUnion).toString(),
    dict_str: Schema.dict(Schema.number()).toString(),
    tuple_str: Schema.tuple([Schema.string(), Schema.boolean()]).toString(),
    intersect_str: Schema.intersect([sUnion, Schema.object({})]).toString(),
  })

  casePass(c)
}

function runCase2() {
  const c = 'case_2_v02_transform_writeback_and_callback_counts'

  // Step 1: default transform (preserve=false) calls callback twice (result then adapted)
  let calls1 = 0
  const seen1: number[] = []
  const s1 = Schema.object({
    n: Schema.transform(Schema.number(), (v) => {
      calls1 += 1
      seen1.push(v)
      return v + calls1
    }),
  })
  const input1 = { n: 3 }
  const out1 = s1(input1)

  trace(c, 1, 'transform_default_two_calls_and_writeback', {
    out_n: out1.n,
    input_n_after: input1.n,
    calls: calls1,
    seen: seen1,
  })

  // Step 2: preserve=true calls callback once and does not write back
  let calls2 = 0
  const s2 = Schema.object({
    n: Schema.transform(Schema.number(), (v) => {
      calls2 += 1
      return v + calls2
    }, true),
  })
  const input2 = { n: 3 }
  const out2 = s2(input2)

  trace(c, 2, 'transform_preserve_one_call_no_writeback', {
    out_n: out2.n,
    input_n_after: input2.n,
    calls: calls2,
  })

  // Step 3: adapted === 0 writes back, adapted === undefined does NOT write back, inner adapted propagation
  const sZero = Schema.object({
    x: Schema.transform(Schema.number(), () => 0),
  })
  const inZero = { x: 5 }
  const outZero = sZero(inZero)

  const sUndef = Schema.object({
    x: Schema.transform(Schema.number(), () => undefined as any),
  })
  const inUndef = { x: 5 }
  const outUndef = sUndef(inUndef)

  const bitSeen: any[] = []
  const sBitTf = Schema.transform(Schema.bitset({ a: 1, b: 2 }), (v) => {
    bitSeen.push(v)
    return v
  })
  const bitTupleArr = Schema.resolve(['a', 'x'], sBitTf, {})
  const bitTupleZero = Schema.resolve(0, sBitTf, {})

  trace(c, 3, 'transform_falsy_writeback_and_inner_adapted', {
    zero_out_x: outZero.x,
    zero_in_x: inZero.x,
    undef_has_x: 'x' in outUndef,
    undef_out_x: outUndef.x === undefined ? null : outUndef.x,
    undef_in_x: inUndef.x,
    bit_arr_len: bitTupleArr.length,
    bit_arr_val: bitTupleArr[0],
    bit_arr_adapted: bitTupleArr[1],
    bit_zero_len: bitTupleZero.length,
    bit_zero_val: bitTupleZero[0],
    bit_zero_adapted: bitTupleZero[1],
    bit_seen: bitSeen,
  })

  casePass(c)
}

function runCase3() {
  const c = 'case_3_v03_object_autofix_union_and_intersect'

  // Step 1: object definition order, missing vs existing nullable, strict vs non-strict unknown
  const sObj = Schema.object({
    a: Schema.string(),
    b: Schema.number().default(2),
  })
  const outEmpty = Schema.resolve({}, sObj, {}, false)[0]
  const outExistUndef = Schema.resolve({ a: undefined, extra: 9 }, sObj, {}, false)[0]
  const outStrict = Schema.resolve({ a: undefined, extra: 9 }, sObj, {}, true)[0]

  trace(c, 1, 'object_keys_missing_nullable_and_strict', {
    empty_keys: Object.keys(outEmpty),
    empty_has_a: 'a' in outEmpty,
    empty_b: outEmpty.b,
    exist_keys: Object.keys(outExistUndef),
    exist_has_a: 'a' in outExistUndef,
    exist_a_is_undef: outExistUndef.a === undefined,
    exist_extra: outExistUndef.extra,
    strict_keys: Object.keys(outStrict),
    strict_has_extra: 'extra' in outStrict,
  })

  // Step 2: autofix on nested object and array, plus nested error path
  const sNested = Schema.object({
    nested: Schema.object({
      num: Schema.number().default(7),
    }),
  })
  const nestedErr = captureErr(() => sNested({ nested: { num: 'bad' } as any }))
  const fixIn: any = { nested: { num: 'bad' } }
  const fixOut = sNested(fixIn, { autofix: true })

  const sArrFix = Schema.array(Schema.number().default(5))
  const arrFixIn: any[] = [1, 'bad', 3]
  const arrFixOut = sArrFix(arrFixIn, { autofix: true })

  trace(c, 2, 'autofix_delete_and_nested_paths', {
    nested_err_msg: nestedErr.message,
    fix_out_num: fixOut.nested.num,
    fix_has_num_after: 'num' in fixIn.nested,
    arr_fix_out: arrFixOut,
    arr_has_1_after: 1 in arrFixIn,
    arr_in_len: arrFixIn.length,
  })

  // Step 3: union partial-mutation visibility without pre-clone, plus all-fail JSON.stringify msg
  const branchObserved: number[] = []
  const sUnionMut = Schema.union([
    Schema.object({
      k: Schema.transform(Schema.number(), (v) => v + 10),
      must: Schema.string().required(),
    }),
    Schema.object({
      k: Schema.transform(Schema.number(), (v) => {
        branchObserved.push(v)
        return v
      }, true),
    }),
  ])
  const uIn: any = { k: 1 }
  const uOut = sUnionMut(uIn)
  const uAllFail = captureErr(() => Schema.union([Schema.string(), Schema.number()])({ bad: 1 }))

  trace(c, 3, 'union_mutation_visibility_and_all_fail', {
    u_out: uOut,
    u_in_k: uIn.k,
    branch_observed: branchObserved,
    all_fail_msg: uAllFail.message,
  })

  // Step 4: intersect empty list, strict inner branches, first-to-win merge, conflict & fallback walk
  const sEmptyInter = Schema.intersect([])
  const emptyInterIn = { z: 1 }
  const emptyInterRes = sEmptyInter(emptyInterIn)

  const sInter = Schema.intersect([
    Schema.object({ a: Schema.number().default(1) }),
    Schema.object({ a: Schema.number().default(99), b: Schema.string().default('hi') }),
  ])
  const interFromUndef = Schema.resolve(undefined, sInter, {}, false)[0]
  const interWithExtra = Schema.resolve({ a: 5, extra: true }, sInter, {}, false)[0]
  const interStrictExtra = Schema.resolve({ a: 5, extra: true }, sInter, {}, true)[0]

  const conflictValErr = captureErr(() => Schema.intersect([Schema.const('a'), Schema.const('b')])('a'))
  const conflictTypeErr = captureErr(() =>
    Schema.intersect([
      Schema.transform(Schema.any(), () => 1, true),
      Schema.transform(Schema.any(), () => 'x', true),
    ])('v'),
  )

  trace(c, 4, 'intersect_strict_merge_conflict_and_fallback', {
    empty_same_ref: emptyInterRes === emptyInterIn,
    from_undef: interFromUndef,
    with_extra_keys: Object.keys(interWithExtra),
    with_extra_a: interWithExtra.a,
    strict_extra_keys: Object.keys(interStrictExtra),
    conflict_val_msg: conflictValErr.message,
    conflict_type_msg: conflictTypeErr.message,
  })

  casePass(c)
}

function runCase4() {
  const c = 'case_4_v04_date_regexp_and_arraybuffer'

  // Step 1: Schema.date()
  const sDate = Schema.date()
  const dOrig = new Date(1704164645000)
  const dPass = sDate(dOrig)
  const dParsed = sDate('2024-01-02T03:04:05.000Z')
  const dErr = captureErr(() => sDate('not-a-date' as any))

  trace(c, 1, 'schema_date_factory', {
    date_str: sDate.toString(),
    same_ref: dPass === dOrig,
    parsed_is_date: dParsed instanceof Date,
    parsed_ms: dParsed.getTime(),
    err_msg: dErr.message,
    err_is_ve: dErr.is_ve,
  })

  // Step 2: Schema.regExp()
  const sRe = Schema.regExp('i')
  const reOrig = /abc/g
  const rePass = sRe(reOrig)
  const reParsed = sRe('^[a-z]+$')
  const reErr = captureErr(() => sRe('[' as any))

  trace(c, 2, 'schema_regexp_factory', {
    re_str: sRe.toString(),
    same_ref: rePass === reOrig,
    parsed_is_re: reParsed instanceof RegExp,
    parsed_source: reParsed.source,
    parsed_flags: reParsed.flags,
    err_msg: reErr.message,
    err_is_ve: reErr.is_ve,
  })

  // Step 3: Schema.arrayBuffer() + encoding ('hex', 'base64') + non-zero byteOffset view
  const sAb = Schema.arrayBuffer()
  const sAbHex = Schema.arrayBuffer('hex')
  const sAbB64 = Schema.arrayBuffer('base64')

  const abOrig = new Uint8Array([1, 2]).buffer
  const sabOrig = new SharedArrayBuffer(2)
  new Uint8Array(sabOrig).set([3, 4])

  const abPass = sAb(abOrig)
  const sabPass = sAb(sabOrig)

  const backing = new Uint8Array([10, 20, 30, 40, 50])
  const subView = backing.subarray(1, 4) // byteOffset=1, byteLength=3 -> [20, 30, 40]
  const fromView = sAb(subView)
  const viewBytes = Array.from(new Uint8Array(fromView))

  const fromHex = Array.from(new Uint8Array(sAbHex('0a141e')))
  const fromB64 = Array.from(new Uint8Array(sAbB64('ChQe')))
  const fromUrlB64 = Array.from(new Uint8Array(sAbB64('-_8=')))
  const abErr = captureErr(() => sAb({} as any))

  trace(c, 3, 'schema_arraybuffer_view_hex_and_base64', {
    ab_str: sAb.toString(),
    ab_same_ref: abPass === abOrig,
    sab_same_ref: sabPass === sabOrig,
    view_is_ab: fromView instanceof ArrayBuffer,
    view_bytes: viewBytes,
    hex_bytes: fromHex,
    b64_bytes: fromB64,
    url_b64_bytes: fromUrlB64,
    ab_err_msg: abErr.message,
    ab_err_is_ve: abErr.is_ve,
  })

  casePass(c)
}

runCase1()
runCase2()
runCase3()
runCase4()
console.log('ALL_SPEC_PASS|4')
