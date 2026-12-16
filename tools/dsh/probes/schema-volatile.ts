import assert from 'node:assert/strict'
import Schema from '@deepseek-ai/schemastery'
import { createVolatile, deepEqual, isVolatile, volatileEntries } from '@deepseek-ai/cosmokit'

function trace(caseName: string, step: number, op: string, payload: Record<string, unknown>) {
  console.log('TRACE|' + JSON.stringify({ case: caseName, step, op, ...payload }))
}

function casePass(caseName: string) {
  console.log('CASE_PASS|' + caseName)
}

function captureErr(fn: () => unknown) {
  try {
    const value = fn()
    return { ok: true, value, message: null, is_ve: false, name: null }
  } catch (e: any) {
    return {
      ok: false,
      value: null,
      message: typeof e?.message === 'string' ? e.message : String(e),
      is_ve: Schema.ValidationError.is(e),
      name: typeof e?.name === 'string' ? e.name : null,
    }
  }
}

function buildConfig() {
  return Schema.object({
    fixed: Schema.string().default('fixed'),
    title: Schema.string().default('hello').volatile(),
    optional: Schema.string().volatile(),
    nested: Schema.object({ count: Schema.number().min(0).volatile().default(1) }).default({}),
    group: Schema.object({ list: Schema.array(Schema.string()) }).default({ list: [] }).volatile(),
  })
}

function runCase1() {
  const c = 'case_1_v01_config_defaults_simplify_autofix_and_freeze'
  const Config = buildConfig()

  // Step 1: line 10 defaults, absent optional volatile, meta, simplify, JSON roundtrip, required & autofix
  const parsed = Config({}) as any
  const optVal = parsed.optional.get()
  const simplParsed = Config.simplify(parsed)
  const rawRoundtrip = JSON.parse(JSON.stringify(Config.toJSON()))
  const reconstructed = new Schema(rawRoundtrip) as any
  const reconChanged = reconstructed({ title: 'changed' })
  const simplChanged = reconstructed.simplify(reconChanged)

  const reqPresent = Schema.string().volatile().required()('present').get()
  const reqMissing = captureErr(() => Schema.string().volatile().required()())
  const negStrict = captureErr(() => Config({ nested: { count: -1 } }))
  const negAutofix = (Config({ nested: { count: -1 } }, { autofix: true }) as any).nested.count.get()
  const titleAutofix = Config({ title: 123 as any }, { autofix: true }) as any

  trace(c, 1, 'config_defaults_and_roundtrip', {
    fixed: parsed.fixed,
    title: parsed.title.get(),
    opt_is_undef: optVal === undefined,
    opt_is_null: optVal === null,
    nested_count: parsed.nested.count.get(),
    title_type: Config.dict?.title?.type,
    title_default: Config.dict?.title?.meta.default,
    title_volatile_meta: Config.dict?.title?.meta.volatile,
    simplify_is_null: simplParsed === null,
    recon_title: reconChanged.title.get(),
    recon_simplify: simplChanged,
    req_present: reqPresent,
    req_missing_ok: reqMissing.ok,
    req_missing_ve: reqMissing.is_ve,
    req_missing_has_msg: reqMissing.message?.includes('missing required value') ?? false,
    neg_strict_ok: negStrict.ok,
    neg_strict_ve: negStrict.is_ve,
    neg_autofix: negAutofix,
    title_autofix_is_vol: isVolatile(titleAutofix.title),
    title_autofix_get: titleAutofix.title.get(),
  })

  // Step 2: line 32 snapshot isolation, Object.keys, freeze, plain objects, cycles, sparse array
  const input = { group: { list: ['a'] } }
  const snapParsed = Config(input) as any
  input.group.list.push('b')
  const groupSnap = snapParsed.group.get()
  const pushErr = captureErr(() => {
    groupSnap.list.push('c')
  })

  const dateErr = captureErr(() => Schema.any().volatile()(new Date()))
  const cyclic: Record<string, unknown> = {}
  cyclic.self = cyclic
  const cyclicTopErr = captureErr(() => Schema.any().volatile()(cyclic))
  const cyclicBoxErr = captureErr(() => Schema.object({ box: Schema.any().volatile() })({ box: cyclic }))

  const sparseIn: any[] = []
  sparseIn[2] = 'z'
  const sparseOut = Schema.array(Schema.string()).volatile()(sparseIn).get()

  trace(c, 2, 'snapshot_freeze_errors_and_sparse', {
    group_list: groupSnap.list,
    group_frozen: Object.isFrozen(groupSnap),
    list_frozen: Object.isFrozen(groupSnap.list),
    push_mut_ok: pushErr.ok,
    group_keys: Object.keys(snapParsed.group),
    date_ok: dateErr.ok,
    date_ve: dateErr.is_ve,
    date_plain: dateErr.message?.includes('plain objects') ?? false,
    date_no_double_prefix: !(dateErr.message?.includes('TypeError:') ?? true),
    cyclic_top_ok: cyclicTopErr.ok,
    cyclic_top_cycles: cyclicTopErr.message?.includes('cycles') ?? false,
    cyclic_box_ve: cyclicBoxErr.is_ve,
    cyclic_box_has_path: cyclicBoxErr.message?.includes('$.box') ?? false,
    cyclic_box_cycles: cyclicBoxErr.message?.includes('cycles') ?? false,
    sparse_len: sparseOut.length,
    sparse_0_in: 0 in sparseOut,
    sparse_2_in: 2 in sparseOut,
    sparse_2_val: sparseOut[2],
  })

  casePass(c)
}

function runCase2() {
  const c = 'case_2_v02_seven_placements_and_shared_node_seen'

  // Step 1: lines 48-54 seven placement rejections even with {} input + sKey placement
  const pArray = captureErr(() => Schema.object({ items: Schema.array(Schema.string().volatile()) })({}))
  const pDict = captureErr(() => Schema.object({ items: Schema.dict(Schema.string().volatile()) })({}))
  const pUnion = captureErr(() => Schema.union([Schema.object({ title: Schema.string().volatile() }), Schema.string()])({}))
  const pTuple = captureErr(() => Schema.object({ items: Schema.tuple([Schema.string().volatile()]) })({}))
  const pIntersect = captureErr(() => Schema.intersect([Schema.object({ title: Schema.string().volatile() })])({}))
  const pTransform = captureErr(() => Schema.transform(Schema.object({ title: Schema.string().volatile() }), (v) => v)({}))
  const pNested = captureErr(() => Schema.object({ block: Schema.object({ title: Schema.string().volatile() }).volatile() })({}))
  const pSkey = captureErr(() => Schema.object({ d: Schema.dict(Schema.string(), Schema.string().volatile()) })({}))

  trace(c, 1, 'seven_placements_and_skey', {
    arr_ok: pArray.ok,
    arr_has_path: pArray.message?.includes('items.*') ?? false,
    dict_ok: pDict.ok,
    dict_has_path: pDict.message?.includes('items.*') ?? false,
    union_ok: pUnion.ok,
    union_has_path: pUnion.message?.includes('title') ?? false,
    tuple_ok: pTuple.ok,
    tuple_has_path: pTuple.message?.includes('items.0') ?? false,
    intersect_ok: pIntersect.ok,
    intersect_has_path: pIntersect.message?.includes('title') ?? false,
    transform_ok: pTransform.ok,
    transform_has_path: pTransform.message?.includes('title') ?? false,
    nested_ok: pNested.ok,
    nested_has_path: pNested.message?.includes('block.title') ?? false,
    skey_ok: pSkey.ok,
    skey_has_path: pSkey.message?.includes('d.<key>') ?? false,
  })

  // Step 2: shared volatile child node visited with blocked=false then blocked=true (and reversed)
  const sharedVol = Schema.string().volatile()
  const leftThenRight = Schema.object({
    left: sharedVol,
    right: Schema.array(sharedVol),
  })
  const rightThenLeft = Schema.object({
    right: Schema.array(sharedVol),
    left: sharedVol,
  })
  const eLR = captureErr(() => leftThenRight({}))
  const eRL = captureErr(() => rightThenLeft({}))

  const validSharedObj = Schema.object({
    a: sharedVol,
    b: sharedVol,
  })
  const okShared = validSharedObj({ a: 'alpha' }) as any

  const ignErr = captureErr(() =>
    Schema.resolve({}, Schema.object({ items: Schema.array(Schema.string().volatile()) }), {
      ignore: () => true,
    }),
  )

  trace(c, 2, 'shared_node_blocked_seen_states', {
    lr_ok: eLR.ok,
    lr_ve: eLR.is_ve,
    lr_has_right: eLR.message?.includes('$.right.*') ?? false,
    rl_ok: eRL.ok,
    rl_ve: eRL.is_ve,
    rl_has_right: eRL.message?.includes('$.right.*') ?? false,
    valid_shared_a: okShared.a.get(),
    valid_shared_b_undef: okShared.b.get() === undefined,
    valid_shared_same_node: validSharedObj.dict?.a === validSharedObj.dict?.b,
    ignore_still_rejects_ok: ignErr.ok,
    ignore_still_rejects_items: ignErr.message?.includes('items.*') ?? false,
  })

  casePass(c)
}

function runCase3() {
  const c = 'case_3_v03_repeat_lazy_metafree_date_and_role'

  // Step 1: line 59 repeat wrapping, array/union wrapped volatile, distinct refs; line 67 role check
  const repeatErr = captureErr(() => Schema.string().volatile().volatile())
  const arrVol = Schema.array(Schema.string()).volatile()(['a'])
  const unionVol = Schema.union([Schema.string(), Schema.number()]).volatile()(1)
  const strVol = Schema.string().volatile()
  const ref1 = strVol('first')
  const ref2 = strVol('first')

  const secretSchema = Schema.object({
    block: Schema.object({
      apiKey: Schema.string().role('secret'),
      title: Schema.string(),
    }).volatile(),
  })
  const secretRestored = new Schema(JSON.parse(JSON.stringify(secretSchema.toJSON())))

  trace(c, 1, 'repeat_wrapping_distinct_and_role', {
    repeat_ok: repeatErr.ok,
    repeat_is_ve: repeatErr.is_ve,
    repeat_name: repeatErr.name,
    repeat_msg: repeatErr.message?.includes('already wrapped') ?? false,
    arr_get: arrVol.get(),
    union_get: unionVol.get(),
    distinct_refs: ref1 !== ref2,
    restored_block_type: secretRestored.dict?.block?.type,
    restored_block_volatile: secretRestored.dict?.block?.meta.volatile,
    restored_apikey_role: secretRestored.dict?.block?.dict?.apiKey?.meta.role,
  })

  // Step 2: line 76 metadata-free serialized nodes; line 85 recursive lazy; line 146 z.date().volatile()
  const plainDeser = new Schema(JSON.parse('{"type":"object","dict":{"enabled":{"type":"boolean"}}}'))
  const dynNestedVol = new Schema(
    JSON.parse('{"type":"object","dict":{"items":{"type":"array","inner":{"type":"string","meta":{"volatile":true}}}}}'),
  )
  const dynNestedErr = captureErr(() => dynNestedVol({ items: [] }))

  function tree(): Schema<any> {
    return Schema.object({ name: Schema.string(), children: Schema.array(Schema.lazy(tree)).default([]) })
  }
  const treeRootOnly = tree()({ name: 'root' })
  const treeWithLeaf = tree()({ name: 'root', children: [{ name: 'leaf' }] })
  const lazyVol = Schema.object({ lazy: Schema.lazy(() => Schema.object({ live: Schema.string().volatile() })) })
  const lazyVolErr1 = captureErr(() => lazyVol({ lazy: { live: 'value' } }))
  // Pre-hydrated lazy.inner must now be rejected even with empty input because inner[kSchema] is truthy
  const lazyVolErr2 = captureErr(() => lazyVol({}))

  const dateVolSchema = Schema.object({ block: Schema.object({ when: Schema.date().volatile() }) })
  const dateVolErr = captureErr(() => dateVolSchema({ block: { when: new Date(0) } }))
  const dateVolAbsent = (dateVolSchema({ block: {} }) as any).block.when.get()

  trace(c, 2, 'metafree_lazy_and_date_volatile', {
    plain_deser: plainDeser({ enabled: true }),
    dyn_nested_ok: dynNestedErr.ok,
    dyn_nested_has_items: dynNestedErr.message?.includes('items.*') ?? false,
    tree_root: treeRootOnly,
    tree_leaf: treeWithLeaf,
    lazy_vol_err1_ok: lazyVolErr1.ok,
    lazy_vol_err1_lazy: lazyVolErr1.message?.includes('$.lazy') ?? false,
    lazy_vol_err2_ok: lazyVolErr2.ok,
    lazy_vol_err2_lazy: lazyVolErr2.message?.includes('$.lazy') ?? false,
    date_vol_ok: dateVolErr.ok,
    date_vol_ve: dateVolErr.is_ve,
    date_vol_path: dateVolErr.message?.includes('$.block.when') ?? false,
    date_vol_absent_undef: dateVolAbsent === undefined,
  })

  casePass(c)
}

function runCase4() {
  const c = 'case_4_v04_line99_config_deep_equal_and_121_133'
  const Config = buildConfig()

  // Step 1: line 99 full Config execution + deepEqual + strict primitives/URL/cycle
  const first = Config({ title: 'a' }) as any
  const second = Config({ title: 'b' }) as any
  const changedFixed = Config({ fixed: 'changed' }) as any

  const c1: Record<string, unknown> = {}
  c1.self = c1
  const c2: Record<string, unknown> = {}
  c2.self = c2

  // Line 121 volatileEntries
  const ref = createVolatile({ nested: 'value' })
  const shared = Object.assign(Object.create(null), { live: ref }) as Record<string, unknown>
  const entCfg: Record<string, unknown> = { list: [shared, shared], opaque: new URL('https://example.com'), plain: 'value' }
  entCfg.self = entCfg
  const entries = volatileEntries(entCfg)
  const selfEntries = volatileEntries(ref)

  // Line 133 sparse slots
  const sparse = new Array(1)
  trace(c, 1, 'line99_line121_line133_parity', {
    eq_ab: deepEqual(first, second, true),
    eq_fixed: deepEqual(first, changedFixed, true),
    eq_ref_str: deepEqual(first.title, 'a', true),
    eq_str_ref: deepEqual('a', first.title, true),
    eq_undef_null_strict: deepEqual([undefined], [null], true),
    eq_undef_null_loose: deepEqual([undefined], [null]),
    eq_date: deepEqual(new Date(0), new Date(0), true),
    eq_regexp: deepEqual(/a/g, /a/i, true),
    eq_url_diff: deepEqual(new URL('https://a.example'), new URL('https://b.example'), true),
    eq_url_norm: deepEqual(new URL('https://EXAMPLE.com:443/'), new URL('https://example.com'), true),
    eq_buf: deepEqual(new Uint8Array([1]).buffer, new Uint8Array([2]).buffer, true),
    eq_cycles: deepEqual(c1, c2, true),
    ent_paths: entries.map((e) => e.path),
    ent_same_ref: entries.length === 2 && entries[0].ref === ref && entries[1].ref === ref,
    self_ent_paths: selfEntries.map((e) => e.path),
    sp_undef_strict: deepEqual(sparse, [undefined], true),
    undef_sp_strict: deepEqual([undefined], sparse, true),
    sp_null_strict: deepEqual(sparse, [null], true),
    sp_null_loose: deepEqual(sparse, [null], false),
    sp_empty_strict: deepEqual(sparse, [], true),
  })

  casePass(c)
}

assert.equal(typeof Schema, 'function')
runCase1()
runCase2()
runCase3()
runCase4()
console.log('ALL_SPEC_PASS|4')
