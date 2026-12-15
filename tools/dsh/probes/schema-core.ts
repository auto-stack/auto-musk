import assert from 'node:assert/strict'
import Schema from '@deepseek-ai/schemastery'
import { clone, deepEqual } from '@deepseek-ai/cosmokit'
import { allocateFromConsumerB } from './schema-core-consumer-b.ts'

function trace(caseName: string, step: number, op: string, payload: Record<string, unknown>) {
  console.log('TRACE|' + JSON.stringify({ case: caseName, step, op, ...payload }))
}

function casePass(caseName: string) {
  console.log('CASE_PASS|' + caseName)
}

function inspectResolveTuple(tuple: [any, any?]) {
  return {
    len: tuple.length,
    has_adapted: tuple.length >= 2,
    adapted_defined: tuple.length >= 2 && tuple[1] !== undefined,
    value: tuple[0] === undefined ? null : tuple[0],
    adapted: tuple.length >= 2 ? (tuple[1] === undefined ? null : tuple[1]) : null,
  }
}

function runCase1() {
  const c = 'case_1_v01_callable_uid_tostring_and_tuple'
  const s1 = Schema.any<any>()
  const shared = { nested: [1, 2] }
  const callRes = s1(shared)
  const resTuple = Schema.resolve(shared, s1, {})
  assert.equal(callRes, shared)
  assert.equal(resTuple[0], shared)

  const bInfo = allocateFromConsumerB()
  const s2 = Schema.any<any>()
  const uids = [s1.uid, bInfo.uid, s2.uid]
  assert.equal(uids[0]! < uids[1]!, true)
  assert.equal(uids[1]! < uids[2]!, true)
  assert.equal(Object.keys(s1).includes('uid'), false)
  assert.equal(bInfo.ownKeys.includes('uid'), false)

  const { toString } = s1
  const detachedS1 = toString()
  trace(c, 1, 'callable_identity_and_uids', {
    same_call_vs_resolve: callRes === resTuple[0],
    same_as_input: callRes === shared,
    tuple_len: resTuple.length,
    uids,
    uid_enumerable_a: Object.keys(s1).includes('uid'),
    uid_enumerable_b: bInfo.ownKeys.includes('uid'),
    detached_a: detachedS1,
    detached_b: bInfo.detachedStr,
  })

  Schema.extend('custom_pair', (data) => {
    if (data === 70) return [7, 0]
    if (data === 71) return [7, undefined]
    if (data === 72) return [7]
    if (data === 'throw_err') throw new Error('custom_pair_boom')
    return [data]
  })
  const custom = Schema({ type: 'custom_pair' } as any)
  const { toString: customToStr } = custom
  assert.equal(customToStr(), 'Schema<custom_pair>')

  const t70 = inspectResolveTuple(Schema.resolve(70, custom, {}))
  const t71 = inspectResolveTuple(Schema.resolve(71, custom, {}))
  const t72 = inspectResolveTuple(Schema.resolve(72, custom, {}))
  const direct70 = custom(70)
  assert.equal(direct70, 7)

  trace(c, 2, 'custom_resolver_tuple_variants', {
    uid: custom.uid,
    detached_to_string: customToStr(),
    direct70,
    t70,
    t71,
    t72,
  })

  const passthroughEmpty = Schema.resolve({ k: 'ok' }, undefined as any, {})
  const passthroughNull = Schema.resolve(null, undefined as any, {})
  trace(c, 3, 'absent_schema_passthrough', {
    obj_len: passthroughEmpty.length,
    obj_val: passthroughEmpty[0],
    null_len: passthroughNull.length,
    null_is_null: passthroughNull[0] === null,
  })

  const dflt = clone({ m: 1 })
  const eq = deepEqual(dflt, { m: 1 }, true)
  trace(c, 4, 'cosmokit_recheck', { eq })

  casePass(c)
}

function runCase2() {
  const c = 'case_2_v02_default_clone_ignore_required_standard'
  const defObj = { count: 1, tags: ['a'] }
  const sDef = Schema.any<any>().default(defObj)
  const out1 = sDef(undefined)
  out1.count = 99
  out1.tags.push('z')
  const out2 = sDef(null)
  assert.equal(defObj.count, 1)
  assert.equal(out2.count, 1)
  assert.deepEqual(out2.tags, ['a'])

  trace(c, 1, 'default_clone_isolation', {
    out1,
    out2,
    original_def: defObj,
    distinct_refs: out1 !== out2 && out2 !== defObj,
  })

  const reqDefault = Schema.any<any>().default({ fallback: true }).required()
  const ignoredTuple = Schema.resolve(undefined, reqDefault, {
    ignore: (data, schema) => data === undefined && Boolean(schema.meta.required),
  })
  assert.equal(ignoredTuple.length, 1)
  assert.equal(ignoredTuple[0], undefined)

  let reqErrMsg = ''
  try {
    Schema.resolve(undefined, reqDefault, {})
  } catch (err: any) {
    reqErrMsg = err.message
  }
  const sOpt = Schema.any<any>()
  const optNull = Schema.resolve(null, sOpt, {})
  const optUndef = Schema.resolve(undefined, sOpt, {})
  trace(c, 2, 'ignore_before_required_and_nullish', {
    ignored_is_undef: ignoredTuple[0] === undefined,
    req_err_msg: reqErrMsg,
    opt_null_is_null: optNull[0] === null,
    opt_undef_is_undef: optUndef[0] === undefined,
  })

  const stdReq = Schema.any<any>().required()
  const stdSchema = stdReq['~standard']
  const okStd = stdSchema.validate({ ok: 1 }) as any
  const badStd = stdSchema.validate(undefined) as any
  trace(c, 3, 'standard_validate_ok_and_missing', {
    vendor: stdSchema.vendor,
    version: stdSchema.version,
    ok_value: okStd.value,
    bad_issue_count: badStd.issues.length,
    bad_msg: badStd.issues[0].message,
    bad_has_path: Object.prototype.hasOwnProperty.call(badStd.issues[0], 'path') && badStd.issues[0].path !== undefined,
  })

  let emptyPathErr: any = null
  try {
    Schema.resolve(undefined, stdReq, { path: [] })
  } catch (err: any) {
    emptyPathErr = err
  }
  const omittedPath = badStd.issues[0].path
  trace(c, 4, 'omitted_vs_empty_path', {
    omitted_is_undef: omittedPath === undefined,
    empty_is_array: Array.isArray(emptyPathErr.options.path),
    empty_len: emptyPathErr.options.path.length,
    empty_msg: emptyPathErr.message,
  })

  casePass(c)
}

function runCase3() {
  const c = 'case_3_v03_error_paths_spoof_and_loose_boundaries'
  const origItemsPath = ['items', 0]
  const ve1 = new Schema.ValidationError('invalid element', { path: origItemsPath })
  assert.equal(ve1.message, '$.items[0] invalid element')
  assert.equal(ve1.options.path, origItemsPath)

  const symNamed = Symbol('tok')
  const symAnon = Symbol()
  const symPath: (string | number | symbol)[] = ['a', symNamed, symAnon, 2]
  const ve2 = new Schema.ValidationError('bad token', { path: symPath })

  const veRoot = new Schema.ValidationError('root bad', {})
  trace(c, 1, 'validation_error_path_formatting', {
    name1: ve1.name,
    msg1: ve1.message,
    same_path_ref: ve1.options.path === origItemsPath,
    is_ve1: Schema.ValidationError.is(ve1),
    msg2: ve2.message,
    msg_root: veRoot.message,
    root_has_path_val: veRoot.options.path !== undefined,
  })

  const spoofedErr = Object.assign(new Error('fake ve'), { name: 'ValidationError' })
  const spoofedTypeErr = new TypeError('fake te')
  spoofedTypeErr.name = 'ValidationError'
  const crossModuleMarker = { [Symbol.for('ValidationError')]: true, message: 'x', options: {} }
  trace(c, 2, 'validation_error_is_checks', {
    spoof_error: Schema.ValidationError.is(spoofedErr),
    spoof_type_error: Schema.ValidationError.is(spoofedTypeErr),
    cross_module_marker: Schema.ValidationError.is(crossModuleMarker),
    null_check: Schema.ValidationError.is(null),
  })

  Schema.extend('spoof_thrower', () => {
    const e = new Error('spoofed plain error')
    e.name = 'ValidationError'
    throw e
  })
  const spoofSchema = Schema({ type: 'spoof_thrower' } as any)
  let caughtPropMsg = ''
  let caughtPropIsVe = true
  try {
    spoofSchema['~standard'].validate('go')
  } catch (err: any) {
    caughtPropMsg = err.message
    caughtPropIsVe = Schema.ValidationError.is(err)
  }
  trace(c, 3, 'standard_propagates_non_validation_error', {
    caught_msg: caughtPropMsg,
    caught_is_ve: caughtPropIsVe,
  })

  const pairStrict = Schema({ type: 'custom_pair' } as any).default(99)
  const pairLoose = pairStrict.loose(true)
  let strictBoom = ''
  try {
    Schema.resolve('throw_err', pairStrict, {})
  } catch (err: any) {
    strictBoom = err.message
  }
  const looseRes = Schema.resolve('throw_err', pairLoose, {})
  trace(c, 4, 'loose_resolver_throw_vs_strict', {
    strict_boom: strictBoom,
    loose_len: looseRes.length,
    loose_val: looseRes[0],
  })

  const missingLoose = Schema({ type: 'missing_kind_xyz' } as any).default('never_used').loose(true)
  let missingErrMsg = ''
  let missingIsVe = false
  try {
    Schema.resolve('anything', missingLoose, { path: ['cfg'] })
  } catch (err: any) {
    missingErrMsg = err.message
    missingIsVe = Schema.ValidationError.is(err)
  }
  trace(c, 5, 'missing_resolver_not_swallowed_by_loose', {
    missing_is_ve: missingIsVe,
    missing_err_msg: missingErrMsg,
  })

  casePass(c)
}

runCase1()
runCase2()
runCase3()
console.log('ALL_SPEC_PASS|3')
