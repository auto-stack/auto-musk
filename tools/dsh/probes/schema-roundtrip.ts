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
    return { ok: true, value, message: null, is_ve: false }
  } catch (e: any) {
    return {
      ok: false,
      value: null,
      message: typeof e?.message === 'string' ? e.message : String(e),
      is_ve: Schema.ValidationError.is(e),
    }
  }
}

class Widget {}

function runCase1() {
  const c = 'case_1_v01_tojson_refs_two_pass_and_callbacks'

  // Step 1: shared ref under multiple keys + dict(sKey) + tuple + node without explicit meta
  const sharedLeaf = Schema.string().default('hi').description('LeafDesc')
  const noMetaNum = Schema.number()
  const sKey = Schema.string().pattern(/^[a-z]+$/)
  const root = Schema.object({
    a: sharedLeaf,
    b: sharedLeaf,
    d: Schema.dict(sharedLeaf, sKey),
    t: Schema.tuple([sharedLeaf, noMetaNum]),
  })

  const wireObj = JSON.parse(JSON.stringify(root.toJSON()))
  const refs = wireObj.refs as Record<string, any>
  const refKeys = Object.keys(refs)
  const rootEntry = refs[String(wireObj.uid)]
  const dictEntry = refs[String(rootEntry.dict.d)]
  const tupleEntry = refs[String(rootEntry.dict.t)]

  const rehydrated = new Schema(wireObj)
  const reA = rehydrated.dict!.a!
  const reB = rehydrated.dict!.b!
  const reD = rehydrated.dict!.d!
  const reT = rehydrated.dict!.t!

  const validOut = rehydrated({ d: { ok: undefined }, t: [undefined, 7] })
  const badKeyErr = captureErr(() => rehydrated({ d: { BAD: 'x' }, t: ['p', 7] }))

  trace(c, 1, 'shared_ref_tojson_and_two_pass_rehydrate', {
    has_uid: typeof wireObj.uid === 'number',
    has_refs: typeof refs === 'object' && refs !== null,
    refs_count: refKeys.length,
    same_shared_uid_in_refs: rootEntry.dict.a === rootEntry.dict.b,
    tuple_shared_uid_eq_a: tupleEntry.list[0] === rootEntry.dict.a,
    dict_inner_eq_a: dictEntry.inner === rootEntry.dict.a,
    has_skey_ref: typeof dictEntry.sKey === 'number',
    rehydrated_is_schema: rehydrated instanceof Schema || Boolean((rehydrated as any)[Symbol.for('schemastery')]),
    new_uid_diff: rehydrated.uid !== root.uid,
    rehydrated_a_same_b: reA === reB,
    rehydrated_dict_inner_same_a: reD.inner === reA,
    rehydrated_tuple_0_same_a: reT.list![0] === reA,
    rehydrated_skey_is_schema: reD.sKey === refs[String(dictEntry.sKey)] || reD.sKey!.type === 'string',
    valid_out: validOut,
    bad_key_err_msg: badKeyErr.message,
  })

  // Step 2: two independent toJSON() calls + exception safety before subsequent calls
  const wireObj2 = JSON.parse(JSON.stringify(root.toJSON()))
  const errCall = captureErr(() => rehydrated({ t: ['ok', 'bad'] }))
  const afterErrOut = rehydrated({ a: 'v', b: 'w', d: { ok: 'yes' }, t: ['p', 3] })

  trace(c, 2, 'roundtrip_idempotence_and_after_error', {
    refs_len_1: Object.keys(wireObj.refs).length,
    refs_len_2: Object.keys(wireObj2.refs).length,
    err_is_ve: errCall.is_ve,
    after_err_out: afterErrOut,
  })

  // Step 3: callback & constructor toJSON + string callback valid & invalid reconstruction
  function addTwo(v: number) { return v + 2 }
  const sTf = Schema.transform(Schema.number(), addTwo)
  const tfWire = JSON.parse(JSON.stringify(sTf.toJSON()))
  const tfRef = tfWire.refs[String(tfWire.uid)]

  const sWidget = Schema.is(Widget)
  const wWire = JSON.parse(JSON.stringify(sWidget.toJSON()))
  const wRef = wWire.refs[String(wWire.uid)]
  const sWidgetRe = new Schema(wWire)
  const wInst = Object.create(Widget.prototype)

  const sNamed = Schema.is('CustomTag')
  const nWire = JSON.parse(JSON.stringify(sNamed.toJSON()))
  const nRef = nWire.refs[String(nWire.uid)]

  const invalidCbWire = {
    uid: 0,
    refs: {
      '0': { type: 'transform', inner: 1, callback: '(', preserve: false, meta: {} },
      '1': { type: 'number', meta: {} },
    },
  }
  const sInvalidCb = new Schema(invalidCbWire as any)
  const invalidCallErr = captureErr(() => sInvalidCb(10))

  const validCbWire = {
    uid: 0,
    refs: {
      '0': { type: 'transform', inner: 1, callback: '(v) => v + 5', preserve: false, meta: {} },
      '1': { type: 'number', meta: {} },
    },
  }
  const sValidCb = new Schema(validCbWire as any)
  const validCbOut = sValidCb(10)

  trace(c, 3, 'callback_constructor_tojson_and_string_rebuild', {
    tf_cb_is_str: typeof tfRef.callback === 'string',
    tf_cb_has_name: String(tfRef.callback).includes('addTwo'),
    widget_ctor_serialized: wRef.constructor,
    widget_re_ok: sWidgetRe(wInst) === wInst,
    widget_re_bad_msg: captureErr(() => sWidgetRe({})).message,
    named_ctor_serialized: nRef.constructor,
    invalid_cb_kept_str: typeof sInvalidCb.callback === 'string' && sInvalidCb.callback === '(',
    invalid_cb_call_ok: invalidCallErr.ok,
    valid_cb_out: validCbOut,
  })

  casePass(c)
}

function runCase2() {
  const c = 'case_2_v02_i18n_merge_desc_badges_and_meta'

  // Step 1: i18n across object, dict($key + $inner), array($inner), tuple($inner array vs object), $desc fallback & $ key filtering
  const sOrig = Schema.object({
    mode: Schema.string().description('StaticOrig'),
    dictField: Schema.dict(Schema.number(), Schema.string()),
    arrField: Schema.array(Schema.string()),
    tupleField: Schema.tuple([Schema.string(), Schema.boolean()]),
  })

  const messages = {
    en: {
      $description: 'Root EN',
      mode: 'Mode EN',
      dictField: {
        $desc: 'Dict EN',
        $key: 'DictKey EN',
        $inner: 'DictVal EN',
      },
      arrField: {
        $desc: 'Arr EN',
        $inner: { $description: 'ArrItem EN', $ignoredDollar: 'secret', plainChild: 'kept' },
      },
      tupleField: {
        $desc: 'Tuple EN',
        $value: ['T0 EN', 'T1 EN'],
      },
    },
    zh: {
      $desc: 'Root ZH',
      mode: { $desc: 'Mode ZH' },
      dictField: {
        $key: { $description: 'DictKey ZH' },
        $inner: 'DictVal ZH',
      },
      arrField: {
        $desc: 'Arr ZH',
        $inner: 'ArrItem ZH',
      },
      tupleField: ['T0 ZH', 'T1 ZH'],
    },
  }

  const sI18n = sOrig.i18n(messages)
  const childTupleObj = Schema.tuple([Schema.object({ a: Schema.string() })]).i18n({
    en: { a: 'FilteredChild', $dollarOnly: 'dropMe' },
  })

  trace(c, 1, 'i18n_locales_fallback_and_extract_keys', {
    root_desc: sI18n.meta.description,
    mode_desc: sI18n.dict!.mode!.meta.description,
    orig_mode_desc_mutated: sOrig.dict!.mode!.meta.description,
    dict_desc: sI18n.dict!.dictField!.meta.description,
    dict_key_desc: sI18n.dict!.dictField!.sKey!.meta.description,
    dict_inner_desc: sI18n.dict!.dictField!.inner!.meta.description,
    arr_desc: sI18n.dict!.arrField!.meta.description,
    arr_inner_desc: sI18n.dict!.arrField!.inner!.meta.description,
    tuple_desc: sI18n.dict!.tupleField!.meta.description,
    tuple_0_desc: sI18n.dict!.tupleField!.list![0]!.meta.description,
    tuple_1_desc: sI18n.dict!.tupleField!.list![1]!.meta.description,
    tuple_filtered_child_a_desc: childTupleObj.list![0]!.dict!.a!.meta.description,
    orig_root_no_desc_still_mutated: sOrig.meta.description,
  })

  // Step 2: badges & metadata setters sharing semantics
  const s1 = Schema.string()
  const s2 = s1.deprecated()
  const s3 = s2.description('Text3').experimental()
  const s4 = s3.comment('C4').link('https://example.com').disabled().collapse().hidden()
  const s5 = s4.disabled(false).collapse(false).hidden(false)

  trace(c, 2, 'badges_and_metadata_sharing', {
    s1_badges: s1.meta.badges ?? null,
    s2_badges: s2.meta.badges ?? null,
    s3_badges: s3.meta.badges ?? null,
    s1_same_badges_ref_s2: s1.meta.badges === s2.meta.badges,
    s2_same_badges_ref_s3: s2.meta.badges === s3.meta.badges,
    s3_desc: s3.meta.description,
    s2_desc: s2.meta.description ?? null,
    s4_comment: s4.meta.comment,
    s4_link: s4.meta.link,
    s4_flags: [s4.meta.disabled, s4.meta.collapse, s4.meta.hidden],
    s5_flags: [s5.meta.disabled, s5.meta.collapse, s5.meta.hidden],
  })

  casePass(c)
}

function runCase3() {
  const c = 'case_3_v03_lazy_evaluation_and_cycles'

  // Step 1: deferred builder invocation + outer meta merge on first call / toJSON
  let callBuilds = 0
  const sLazyCall = Schema.lazy(() => {
    callBuilds += 1
    return Schema.string().min(2)
  }).default('outerDef')

  const callsBeforeRun = callBuilds
  const res1 = sLazyCall(undefined)
  const callsAfterFirst = callBuilds
  const res2 = sLazyCall('abc')
  const callsAfterSecond = callBuilds

  let reqBuilds = 0
  const sLazyReq = Schema.lazy(() => {
    reqBuilds += 1
    return Schema.string().required()
  }).default('outerIgnored')
  const reqErr = captureErr(() => sLazyReq(undefined))
  const reqBuildsAfterErr = reqBuilds
  const reqOkAfterErr = sLazyReq('ok')
  const reqBuildsAfterOk = reqBuilds

  let jsonBuilds = 0
  const sLazyJson = Schema.lazy(() => {
    jsonBuilds += 1
    return Schema.number().min(2)
  }).description('LazyNum')
  const jsonBuildsBefore = jsonBuilds
  const j1 = JSON.parse(JSON.stringify(sLazyJson.toJSON()))
  const jsonBuildsAfterFirst = jsonBuilds
  const j2 = JSON.parse(JSON.stringify(sLazyJson.toJSON()))
  const jsonBuildsAfterSecond = jsonBuilds
  const innerRef = j1.refs[String(j1.refs[String(j1.uid)].inner)]

  trace(c, 1, 'lazy_deferred_builder_until_call_or_tojson', {
    lazy_str_before: sLazyCall.toString(),
    calls_before_run: callsBeforeRun,
    calls_after_first: callsAfterFirst,
    calls_after_second: callsAfterSecond,
    res1,
    res2,
    req_err_msg: reqErr.message,
    req_builds_after_err: reqBuildsAfterErr,
    req_ok_after_err: reqOkAfterErr,
    req_builds_after_ok: reqBuildsAfterOk,
    json_builds_before: jsonBuildsBefore,
    json_builds_after_first: jsonBuildsAfterFirst,
    json_builds_after_second: jsonBuildsAfterSecond,
    j1_inner_desc: innerRef.meta.description,
    j1_inner_min: innerRef.meta.min,
    j1_refs_eq_j2_refs: Object.keys(j1.refs).length === Object.keys(j2.refs).length,
  })

  // Step 2: recursive Tree lazy evaluation & roundtrip
  let treeBuilds = 0
  const Tree: Schema = Schema.lazy(() => {
    treeBuilds += 1
    return Schema.object({
      name: Schema.string().required(),
      children: Schema.array(Tree).default([]),
    })
  })
  const leafOut = Tree({ name: 'root' })
  const nestedOut = Tree({ name: 'root', children: [{ name: 'c1' }] })
  const treeWire = JSON.parse(JSON.stringify(Tree.toJSON()))
  const treeRe = new Schema(treeWire)
  const reOut = treeRe({ name: 're', children: [{ name: 'rc1' }] })

  trace(c, 2, 'lazy_recursive_tree_and_roundtrip', {
    tree_builds: treeBuilds,
    leaf_out: leafOut,
    nested_out: nestedOut,
    tree_wire_refs_count: Object.keys(treeWire.refs).length,
    tree_re_out: reOut,
  })

  casePass(c)
}

function runCase4() {
  const c = 'case_4_v04_simplify_all_branches'

  // Step 1: object vs dict simplify, default matching, unknown key filtering
  const sObj = Schema.object({
    a: Schema.string().default('def'),
    b: Schema.number(),
    opt: Schema.string(),
  })
  const objPartial = sObj.simplify({ a: 'def', b: 1, extra: 'drop' } as any)
  const objAllDefault = sObj.simplify({ a: 'def', extra: 'drop' } as any)
  const objNull = sObj.simplify(null as any)

  const sDict = Schema.dict(Schema.string().default('v'))
  const dictKeepNull = sDict.simplify({ k1: 'v', k2: 'keep' })
  const dictEmpty = sDict.simplify({})

  trace(c, 1, 'simplify_object_and_dict', {
    obj_partial: objPartial,
    obj_all_default: objAllDefault,
    obj_null: objNull,
    dict_keep_null: dictKeepNull,
    dict_empty: dictEmpty,
  })

  // Step 2: array (dense + sparse holes), tuple, union, intersect
  const sArr = Schema.array(Schema.string().default('d'))
  const spArr: any[] = []
  spArr.length = 3
  spArr[1] = 'd'
  spArr[2] = 'k'
  const arrDense = sArr.simplify(['x', 'd', 'k'])
  const arrSparse = sArr.simplify(spArr)

  const sTup = Schema.tuple([Schema.string().default('a'), Schema.number()])
  const tupSim = sTup.simplify(['a', 2, 'tail'] as any)

  const sUnion = Schema.union([
    Schema.object({ kind: Schema.const('a'), x: Schema.number().default(1) }),
    Schema.object({ kind: Schema.const('b'), y: Schema.string().default('z') }),
  ])
  const unionMatchB = sUnion.simplify({ kind: 'b', y: 'z' })
  const unionNoMatch = sUnion.simplify({ kind: 'c', raw: true } as any)

  const sInter = Schema.intersect([
    Schema.object({ a: Schema.number().default(1) }),
    Schema.object({ b: Schema.string().default('z') }),
  ])
  const interPartial = sInter.simplify({ a: 5, b: 'z' })

  trace(c, 2, 'simplify_array_tuple_union_and_intersect', {
    arr_dense: arrDense,
    arr_sparse: arrSparse,
    tup_sim: tupSim,
    union_match_b: unionMatchB,
    union_no_match: unionNoMatch,
    inter_partial: interPartial,
  })

  casePass(c)
}

runCase1()
runCase2()
runCase3()
runCase4()
console.log('ALL_SPEC_PASS|4')
