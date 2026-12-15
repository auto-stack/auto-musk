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
  const c = 'case_1_v01_from_never_const_is_and_formatters'

  // Schema.from: nullish -> any, existing Schema identity, literals -> required const
  const fNull = Schema.from(null)
  const fUndef = Schema.from(undefined)
  const existing = Schema.string().min(2)
  const fExisting = Schema.from(existing)
  const fStrLit = Schema.from('hello')
  const fNumLit = Schema.from(0)
  const fBoolLit = Schema.from(false)

  assert.equal(fNull.type, 'any')
  assert.equal(fUndef.type, 'any')
  assert.equal(fExisting, existing)
  assert.equal(fExisting.uid, existing.uid)
  assert.equal(fStrLit.type, 'const')
  assert.equal(fStrLit.meta.required, true)
  assert.equal(fNumLit.type, 'const')
  assert.equal(fNumLit.meta.required, true)
  assert.equal(fBoolLit.type, 'const')
  assert.equal(fBoolLit.meta.required, true)

  const litStrOk = fStrLit('hello')
  const litStrMiss = captureErr(() => fStrLit(undefined))
  const litStrWrong = captureErr(() => fStrLit('world'))
  const litZeroOk = fNumLit(0)
  const litZeroMiss = captureErr(() => fNumLit(undefined))
  const litFalseOk = fBoolLit(false)
  const litFalseWrong = captureErr(() => fBoolLit(true))

  trace(c, 1, 'from_nullish_identity_literals', {
    null_type: fNull.type,
    undef_type: fUndef.type,
    existing_same: fExisting === existing,
    existing_same_uid: fExisting.uid === existing.uid,
    str_lit_type: fStrLit.type,
    str_lit_req: !!fStrLit.meta.required,
    str_lit_ok: litStrOk,
    str_lit_miss_msg: litStrMiss.message,
    str_lit_miss_ve: litStrMiss.is_ve,
    str_lit_wrong_msg: litStrWrong.message,
    zero_lit_ok: litZeroOk,
    zero_lit_miss_msg: litZeroMiss.message,
    false_lit_ok: litFalseOk,
    false_lit_wrong_msg: litFalseWrong.message,
  })

  // Schema.from: built-in ctors, custom ctor, spoofed String ctor, unknown plain object -> TypeError
  class BaseWidget {
    tag = 'base'
  }
  class SubWidget extends BaseWidget {
    sub = true
  }
  function FakeString() {}
  Object.defineProperty(FakeString, 'name', { value: 'String' })
  function FakeBaseWidget() {}
  Object.defineProperty(FakeBaseWidget, 'name', { value: 'BaseWidget' })

  const fString = Schema.from(String)
  const fNumber = Schema.from(Number)
  const fBoolean = Schema.from(Boolean)
  const fFunction = Schema.from(Function)
  const fCustom = Schema.from(BaseWidget)
  const fFakeString = Schema.from(FakeString as any)
  const fPlainErr = captureErr(() => Schema.from({ a: 1 } as any))

  assert.equal(fString.type, 'string')
  assert.equal(fNumber.type, 'number')
  assert.equal(fBoolean.type, 'boolean')
  assert.equal(fFunction.type, 'function')
  assert.equal(fCustom.type, 'is')
  assert.equal(fFakeString.type, 'is')
  assert.equal(fPlainErr.ok, false)
  assert.equal(fPlainErr.name, 'TypeError')
  assert.equal(fPlainErr.is_ve, false)

  trace(c, 2, 'from_constructors_and_unknown', {
    string_type: fString.type,
    string_req: !!fString.meta.required,
    number_type: fNumber.type,
    number_req: !!fNumber.meta.required,
    boolean_type: fBoolean.type,
    boolean_req: !!fBoolean.meta.required,
    function_type: fFunction.type,
    function_req: !!fFunction.meta.required,
    custom_type: fCustom.type,
    custom_req: !!fCustom.meta.required,
    custom_str: fCustom.toString(),
    fake_string_type: fFakeString.type,
    fake_string_str: fFakeString.toString(),
    plain_err_name: fPlainErr.name,
    plain_err_msg: fPlainErr.message,
    plain_err_ve: fPlainErr.is_ve,
  })

  // Schema.is(ctor) vs Schema.is(name), prototype chain, spoofed objects, null-proto, primitives
  const sIsCtor = Schema.is(BaseWidget)
  const sIsName = Schema.is('BaseWidget')
  const sIsStrCtor = Schema.is(String)
  const sIsStrName = Schema.is('String')
  const sIsObjName = Schema.is('Object')

  const baseInst = new BaseWidget()
  const subInst = new SubWidget()
  const fakeInst = new (FakeBaseWidget as any)()
  const spoofOwn = { constructor: { name: 'BaseWidget' } }
  const nullProto = Object.create(null)

  const ctorBaseOk = sIsCtor(baseInst) === baseInst
  const ctorSubOk = sIsCtor(subInst) === subInst
  const ctorFakeErr = captureErr(() => sIsCtor(fakeInst))
  const ctorSpoofErr = captureErr(() => sIsCtor(spoofOwn as any))
  const ctorStrPrimErr = captureErr(() => sIsStrCtor('abc' as any))

  const nameBaseOk = sIsName(baseInst) === baseInst
  const nameSubOk = sIsName(subInst) === subInst
  const nameFakeOk = sIsName(fakeInst) === fakeInst
  const nameSpoofErr = captureErr(() => sIsName(spoofOwn))
  const nameNullProtoErr = captureErr(() => sIsObjName(nullProto))
  const nameStrPrimOk = sIsStrName('abc') === 'abc'
  const nameReqNullErr = captureErr(() => sIsName.required()(null))

  trace(c, 3, 'is_ctor_name_proto_and_spoof', {
    ctor_base_ok: ctorBaseOk,
    ctor_sub_ok: ctorSubOk,
    ctor_fake_msg: ctorFakeErr.message,
    ctor_spoof_msg: ctorSpoofErr.message,
    ctor_str_prim_msg: ctorStrPrimErr.message,
    name_base_ok: nameBaseOk,
    name_sub_ok: nameSubOk,
    name_fake_ok: nameFakeOk,
    name_spoof_msg: nameSpoofErr.message,
    name_null_proto_msg: nameNullProtoErr.message,
    name_str_prim_ok: nameStrPrimOk,
    name_req_null_msg: nameReqNullErr.message,
  })

  // never, boolean, function, formatters
  const sNever = Schema.never()
  const neverNull = sNever(null)
  const neverUndef = sNever(undefined)
  const neverZeroErr = captureErr(() => sNever(0 as any))
  const neverEmptyErr = captureErr(() => sNever('' as any))
  const neverReqNullErr = captureErr(() => sNever.required()(null as any))

  const sBool = Schema.boolean()
  const boolTrue = sBool(true)
  const boolFalse = sBool(false)
  const boolZeroErr = captureErr(() => sBool(0 as any))
  const boolStrErr = captureErr(() => sBool('true' as any))

  const sFunc = Schema.function()
  const sampleFn = () => 1
  const funcOk = sFunc(sampleFn) === sampleFn
  const funcObjErr = captureErr(() => sFunc({} as any))

  trace(c, 4, 'never_boolean_function_and_formatters', {
    never_null_is_null: neverNull === null,
    never_undef_is_undef: neverUndef === undefined,
    never_zero_msg: neverZeroErr.message,
    never_empty_msg: neverEmptyErr.message,
    never_req_null_msg: neverReqNullErr.message,
    bool_true: boolTrue,
    bool_false: boolFalse,
    bool_zero_msg: boolZeroErr.message,
    bool_str_msg: boolStrErr.message,
    func_ok: funcOk,
    func_obj_msg: funcObjErr.message,
    fmt_never: sNever.toString(),
    fmt_string: Schema.string().toString(),
    fmt_number: Schema.number().toString(),
    fmt_boolean: sBool.toString(),
    fmt_bitset: Schema.bitset({ a: 1 }).toString(),
    fmt_function: sFunc.toString(),
    fmt_const_str: Schema.const('a"b').toString(),
    fmt_const_num: String(Schema.const(7).toString()),
    fmt_is_ctor: sIsCtor.toString(),
    fmt_is_name: sIsName.toString(),
  })

  casePass(c)
}

function runCase2() {
  const c = 'case_2_v02_number_step_range_and_string_pattern'

  // Decimal step starting from min (0.1 + k * 0.2)
  const sStep = Schema.number().min(0.1).step(0.2)
  const step01 = sStep(0.1)
  const step03 = sStep(0.3)
  const step05 = sStep(0.5)
  const step02Err = captureErr(() => sStep(0.2))
  const step00Err = captureErr(() => sStep(0))
  const stepStrErr = captureErr(() => sStep('0.3' as any))

  // Negative step uses Math.abs(step) but keeps original meta.step in message
  const sNegStep = Schema.number().min(0.1).step(-0.2)
  const negStep03 = sNegStep(0.3)
  const negStep02Err = captureErr(() => sNegStep(0.2))

  // step(0) skips multiple check
  const sZeroStep = Schema.number().step(0)
  const zeroStepVal = sZeroStep(0.123)

  trace(c, 1, 'number_step_decimal_neg_and_zero', {
    step_01: step01,
    step_03: step03,
    step_05: step05,
    step_02_msg: step02Err.message,
    step_00_msg: step00Err.message,
    step_str_msg: stepStrErr.message,
    neg_step_03: negStep03,
    neg_step_02_msg: negStep02Err.message,
    zero_step_val: zeroStepVal,
  })

  // Scientific notation, bounds priority (max before min), NaN / Infinity
  const sSciStep = Schema.number().step(1e-7)
  const sci1 = captureErr(() => sSciStep(1e-7))
  const sci2 = captureErr(() => sSciStep(2e-7))
  const sci3 = captureErr(() => sSciStep(3e-7))

  const sSciMin = Schema.number().min(1e-7).step(0.1)
  const sciMinOk = captureErr(() => sSciMin(1e-7))
  const sciMinBad = captureErr(() => sSciMin(0.1))

  const sBigStep = Schema.number().step(1e21)
  const bigStepOk = captureErr(() => sBigStep(2e21))

  const sInvBounds = Schema.number().min(10).max(5)
  const invBoundsErr = captureErr(() => sInvBounds(7))

  const nanPlain = Number.isNaN(Schema.number()(NaN))
  const nanStepErr = captureErr(() => Schema.number().step(1)(NaN))
  const posInfErr = captureErr(() => Schema.number().max(10)(Infinity))
  const negInfErr = captureErr(() => Schema.number().min(0)(-Infinity))

  trace(c, 2, 'number_scientific_bounds_and_specials', {
    sci1_ok: sci1.ok,
    sci2_ok: sci2.ok,
    sci3_ok: sci3.ok,
    sci3_msg: sci3.message,
    sci_min_ok: sciMinOk.ok,
    sci_min_bad_ok: sciMinBad.ok,
    big_step_ok: bigStepOk.ok,
    inv_bounds_msg: invBoundsErr.message,
    nan_plain_is_nan: nanPlain,
    nan_step_msg: nanStepErr.message,
    pos_inf_msg: posInfErr.message,
    neg_inf_msg: negInfErr.message,
  })

  // Schema.natural() and Schema.percent()
  const sNat = Schema.natural()
  const nat0 = sNat(0)
  const nat42 = sNat(42)
  const natNegErr = captureErr(() => sNat(-1))
  const natFracErr = captureErr(() => sNat(1.5))

  const sPct = Schema.percent()
  const pct0 = sPct(0)
  const pct29 = sPct(0.29)
  const pct57 = sPct(0.57)
  const pct1 = sPct(1)
  const pctHiErr = captureErr(() => sPct(1.01))
  const pctLoErr = captureErr(() => sPct(-0.01))
  const pctStepErr = captureErr(() => sPct(0.005))

  trace(c, 3, 'natural_and_percent', {
    nat_meta_step: sNat.meta.step,
    nat_meta_min: sNat.meta.min,
    nat_0: nat0,
    nat_42: nat42,
    nat_neg_msg: natNegErr.message,
    nat_frac_msg: natFracErr.message,
    pct_meta_step: sPct.meta.step,
    pct_meta_min: sPct.meta.min,
    pct_meta_max: sPct.meta.max,
    pct_meta_role: sPct.meta.role,
    pct_0: pct0,
    pct_29: pct29,
    pct_57: pct57,
    pct_1: pct1,
    pct_hi_msg: pctHiErr.message,
    pct_lo_msg: pctLoErr.message,
    pct_step_msg: pctStepErr.message,
  })

  // String: non-BMP UTF-16 length, pattern-before-length error priority, flags i/m/s/u/y, role/extra
  const smile = '😀'
  const twoSmiles = '😀😀'
  const sMax1 = Schema.string().max(1)
  const sExact2 = Schema.string().min(2).max(2)
  const sBothFail = Schema.string().pattern(/^[a-z]+$/i).max(1)
  const sRole = Schema.string().role('secret', { mask: true })

  const max1Err = captureErr(() => sMax1(smile))
  const exact2Ok = sExact2(smile)
  const bothFailErr = captureErr(() => sBothFail(twoSmiles))

  const flagIOk = Schema.string().pattern(/^abc$/i)('AbC')
  const flagINo = captureErr(() => Schema.string().pattern(/^abc$/)('AbC'))
  const flagMOk = Schema.string().pattern(/^bar$/m)('foo\nbar')
  const flagMNo = captureErr(() => Schema.string().pattern(/^bar$/)('foo\nbar'))
  const flagSOk = Schema.string().pattern(/^a.b$/s)('a\nb')
  const flagSNo = captureErr(() => Schema.string().pattern(/^a.b$/)('a\nb'))
  const flagUOk = Schema.string().pattern(/^.$/u)(smile)
  const flagUNo = captureErr(() => Schema.string().pattern(/^.$/)(smile))
  const flagYOk = Schema.string().pattern(/foo/y)('foobar')
  const flagYNo = captureErr(() => Schema.string().pattern(/foo/y)('barfoo'))

  trace(c, 4, 'string_utf16_pattern_priority_and_flags', {
    max1_msg: max1Err.message,
    exact2_ok: exact2Ok === smile,
    both_fail_msg: bothFailErr.message,
    pattern_meta: sBothFail.meta.pattern,
    role_meta_role: sRole.meta.role,
    role_meta_extra: sRole.meta.extra,
    flag_i_ok: flagIOk,
    flag_i_no_msg: flagINo.message,
    flag_m_ok: flagMOk,
    flag_m_no_msg: flagMNo.message,
    flag_s_ok: flagSOk,
    flag_s_no_msg: flagSNo.message,
    flag_u_ok: flagUOk === smile,
    flag_u_no_msg: flagUNo.message,
    flag_y_ok: flagYOk,
    flag_y_no_msg: flagYNo.message,
  })

  casePass(c)
}

function runCase3() {
  const c = 'case_3_v03_bitset_and_const_identity'

  const rawBits: any = { a: 1, b: 2, c: 4, badStr: 'x', badBool: true, badNull: null }
  const sBits = Schema.bitset(rawBits)
  const bitKeys = Object.keys(sBits.bits!)

  const arrAx = ['a', 'x']
  const resAx = Schema.resolve(arrAx, sBits, {})
  const arrDup = ['b', 'a', 'b', 'x']
  const resDup = Schema.resolve(arrDup, sBits, {})
  const resZero = Schema.resolve(0, sBits, {})
  const resEmpty = Schema.resolve([], sBits, {})
  const resUnknownOnly = Schema.resolve(['x'], sBits, {})
  const resUndef = Schema.resolve(undefined, sBits, {})
  const resNum3 = Schema.resolve(3, sBits, {})
  const resNum5 = Schema.resolve(5, sBits, {})

  assert.equal(resAx.length, 2)
  assert.equal(resAx[0], 1)
  assert.equal(resAx[1], arrAx)
  assert.equal(resZero.length, 1)
  assert.equal(resZero[0], 0)

  trace(c, 1, 'bitset_filter_tuples_and_order', {
    bit_keys: bitKeys,
    default_val: sBits.meta.default,
    ax_len: resAx.length,
    ax_val: resAx[0],
    ax_adapted: resAx[1],
    ax_same_ref: resAx[1] === arrAx,
    dup_len: resDup.length,
    dup_val: resDup[0],
    dup_adapted: resDup[1],
    zero_len: resZero.length,
    zero_val: resZero[0],
    empty_len: resEmpty.length,
    empty_val: resEmpty[0],
    unk_len: resUnknownOnly.length,
    unk_val: resUnknownOnly[0],
    undef_len: resUndef.length,
    undef_val: resUndef[0],
    num3_len: resNum3.length,
    num3_val: resNum3[0],
    num3_adapted: resNum3[1],
    num5_len: resNum5.length,
    num5_val: resNum5[0],
    num5_adapted: resNum5[1],
  })

  // Custom default(3), errors on non-string elements / bad types, 32-bit negative bit
  const sBitsDef3 = sBits.default(3)
  const def3Num3 = Schema.resolve(3, sBitsDef3, {})
  const def3Arr = Schema.resolve(['b', 'a'], sBitsDef3, {})
  const def3Zero = Schema.resolve(0, sBitsDef3, {})
  const nonStrErr = captureErr(() => Schema.resolve(['a', 123], sBits, { path: ['flags'] }))
  const badTypeErr = captureErr(() => Schema.resolve('a', sBits, { path: ['flags'] }))

  const sHigh = Schema.bitset({ low: 1, high: -2147483648 })
  const resHighArr = Schema.resolve(['low', 'high'], sHigh, {})
  const resHighNum = Schema.resolve(-2147483647, sHigh, {})

  trace(c, 2, 'bitset_custom_default_errors_and_32bit', {
    def3_num3_len: def3Num3.length,
    def3_num3_val: def3Num3[0],
    def3_arr_len: def3Arr.length,
    def3_arr_val: def3Arr[0],
    def3_zero_len: def3Zero.length,
    def3_zero_val: def3Zero[0],
    def3_zero_adapted: def3Zero[1],
    non_str_msg: nonStrErr.message,
    non_str_ve: nonStrErr.is_ve,
    bad_type_msg: badTypeErr.message,
    high_arr_val: resHighArr[0],
    high_num_adapted: resHighNum[1],
  })

  // const object identity preservation
  const origDef = { k: 1, nested: [2, 3] }
  const sConstObj = Schema.const(origDef)
  const inputCopy = { k: 1, nested: [2, 3] }
  const constRes = Schema.resolve(inputCopy, sConstObj, {})
  const constMismatch = captureErr(() => Schema.resolve({ k: 2, nested: [2, 3] }, sConstObj, { path: ['cfg'] }))

  assert.equal(constRes.length, 1)
  assert.equal(constRes[0], origDef)
  assert.notEqual(constRes[0], inputCopy)

  trace(c, 3, 'const_object_identity', {
    len: constRes.length,
    same_as_def: constRes[0] === origDef,
    same_as_input: constRes[0] === inputCopy,
    mismatch_msg: constMismatch.message,
    mismatch_ve: constMismatch.is_ve,
  })

  casePass(c)
}

runCase1()
runCase2()
runCase3()
console.log('ALL_SPEC_PASS|3')
