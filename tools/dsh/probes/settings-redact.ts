import assert from 'node:assert/strict'
import Schema from '@deepseek-ai/schemastery'
import { redactSecrets as redactBarrel } from '@deepseek-ai/dsh-settings'
import { redactSecrets as redactDirect } from './rc/packages/settings/settings/src/redact.ts'

function trace(caseName: string, step: number, op: string, payload: Record<string, unknown>) {
  console.log('TRACE|' + JSON.stringify({ case: caseName, step, op, ...payload }))
}

function casePass(caseName: string) {
  console.log('CASE_PASS|' + caseName)
}

function buildProfile() {
  return Schema.object({
    apiKey: Schema.string().role('secret'),
    apiKeyEnv: Schema.string().role('credential-ref'),
    baseURL: Schema.string(),
  })
}

function buildAdapter() {
  const Profile = buildProfile()
  return Schema.object({
    apiKey: Schema.string().role('secret'),
    providers: Schema.dict(Profile),
    fallbacks: Schema.array(Profile),
    nested: Schema.object({
      token: Schema.string().role('secret'),
    }),
  })
}

function runCase1() {
  const c = 'case_1_v01_adapter_containers_unset_and_falsy_values'
  const Adapter = buildAdapter()

  // Step 1: full container stripping + undefined top-level input
  const r1 = redactBarrel(Adapter as Schema<never>, {
    apiKey: 'top-secret',
    providers: {
      openai: { apiKey: 'sk-live', apiKeyEnv: 'OPENAI_API_KEY', baseURL: 'https://x' },
      anthropic: { apiKeyEnv: 'ANTHROPIC_API_KEY' },
    },
    fallbacks: [{ apiKey: 'fb', baseURL: 'https://y' }],
    nested: {},
  })
  const rUnset = redactDirect(Adapter as Schema<never>, undefined)

  trace(c, 1, 'adapter_strip_and_undefined_root', {
    r1_value: r1.value,
    r1_secrets: r1.secrets,
    unset_is_undef: rUnset.value === undefined,
    unset_secrets: rUnset.secrets,
  })

  // Step 2: null / false / "" vs undefined (V-01), parent-missing, secret-role container, dict-of-secret
  const FalsySchema = Schema.object({
    k_null: Schema.string().role('secret'),
    k_false: Schema.string().role('secret'),
    k_empty: Schema.string().role('secret'),
    k_zero: Schema.string().role('secret'),
    k_undef: Schema.string().role('secret'),
    k_missing: Schema.string().role('secret'),
  })
  const rFalsy = redactDirect(FalsySchema as Schema<never>, {
    k_null: null,
    k_false: false,
    k_empty: '',
    k_zero: 0,
    k_undef: undefined,
  })
  const Weird = Schema.object({ blob: Schema.object({ inner: Schema.string() }).role('secret') })
  const rWeird = redactDirect(Weird as Schema<never>, { blob: { inner: 'x' } })
  const Tokens = Schema.object({ tokens: Schema.dict(Schema.string().role('secret')) })
  const rTokens = redactDirect(Tokens as Schema<never>, { tokens: { a: 'x', b: 'y' } })

  trace(c, 2, 'falsy_null_opaque_container_and_dict_secret', {
    falsy_value_keys: Object.keys((rFalsy.value as Record<string, unknown>) ?? {}),
    falsy_secrets: rFalsy.secrets,
    weird_value: rWeird.value,
    weird_secrets: rWeird.secrets,
    tokens_value: rTokens.value,
    tokens_secrets: rTokens.secrets,
  })

  casePass(c)
}

function runCase2() {
  const c = 'case_2_v02_immutability_unknown_keys_and_malformed'
  const Adapter = buildAdapter()

  // Step 1: frozen input never mutated + unknown keys preserved
  const input = Object.freeze({
    apiKey: 'frozen',
    extra: Object.freeze({ keep: true }),
  })
  const rFrozen = redactDirect(Adapter as Schema<never>, input)
  const frozenVal = rFrozen.value as Record<string, unknown>

  // Step 2: malformed container values & missing relation maps tolerated
  const rMal = redactDirect(Adapter as Schema<never>, {
    providers: 'not-a-dict',
    fallbacks: 'not-an-array',
  })
  const rNoDict = redactDirect({ type: 'dict' } as Schema<never>, { k: 'v' })
  const rNoObj = redactDirect({ type: 'object' } as Schema<never>, { k: 'v' })
  const rNoArr = redactDirect({ type: 'array' } as Schema<never>, ['v'])

  trace(c, 1, 'immutability_unknown_malformed_and_bare_nodes', {
    input_still_has_key: input.apiKey === 'frozen',
    frozen_extra: frozenVal.extra,
    frozen_nested_is_undef: 'nested' in frozenVal && frozenVal.nested === undefined,
    mal_value: rMal.value,
    mal_secrets: rMal.secrets,
    nodict: rNoDict,
    noobj: rNoObj,
    noarr: rNoArr,
  })

  casePass(c)
}

function runCase3() {
  const c = 'case_3_v02_union_intersect_transform_and_dedup'

  // Step 1: union + intersect + transform + empty union
  const sBranches = Schema.object({
    union: Schema.union([
      Schema.object({ token: Schema.string().role('secret') }),
      Schema.object({ token: Schema.string() }),
    ]),
    intersection: Schema.intersect([
      Schema.object({ token: Schema.string().role('secret') }),
      Schema.object({ name: Schema.string() }),
    ]),
    transformed: Schema.transform(Schema.object({ token: Schema.string().role('secret') }), (v) => v),
  })
  const rBranches = redactDirect(sBranches as Schema<never>, {
    union: { token: 'union-secret' },
    intersection: { token: 'intersection-secret', name: 'visible' },
    transformed: { token: 'transformed-secret' },
  })
  const rBareUnion = redactDirect(new Schema({ type: 'union' }) as Schema<never>, 'visible')

  // Step 2: dotted key vs segmented path collision check + repeated path first-order + set OR + call isolation
  const sDedup = Schema.object({
    dup: Schema.union([
      Schema.object({ secret: Schema.string() }),
      Schema.object({ secret: Schema.string().role('secret') }),
    ]),
    dotKey: Schema.object({ 'a.b': Schema.string().role('secret') }),
    nested: Schema.object({ a: Schema.object({ b: Schema.string().role('secret') }) }),
  })
  const sMultiOrder = Schema.intersect([
    Schema.object({ x: Schema.string().role('secret'), y: Schema.string() }),
    Schema.object({ y: Schema.string().role('secret'), x: Schema.string() }),
  ])
  const rDedupFirst = redactDirect(sDedup as Schema<never>, {
    dup: { secret: 's1' },
    dotKey: { 'a.b': 'dotv' },
    nested: { a: {} },
  })
  const rMultiOrder1 = redactDirect(sMultiOrder as Schema<never>, { x: 'vx', y: undefined })
  const rMultiOrder2 = redactDirect(sMultiOrder as Schema<never>, { x: undefined, y: 'vy' })

  trace(c, 1, 'union_intersect_transform_collision_and_dedup', {
    branches_value: rBranches.value,
    branches_secrets: rBranches.secrets,
    bare_union: rBareUnion,
    dedup_value: rDedupFirst.value,
    dedup_secrets: rDedupFirst.secrets,
    multi1_secrets: rMultiOrder1.secrets,
    multi2_secrets: rMultiOrder2.secrets,
  })

  casePass(c)
}

function runCase4() {
  const c = 'case_4_v03_line67_volatile_roundtrip_and_barrel'
  const schema = Schema.object({
    block: Schema.object({
      apiKey: Schema.string().role('secret'),
      title: Schema.string(),
    }).volatile(),
  })
  const restored = new Schema(JSON.parse(JSON.stringify(schema.toJSON())))
  const payload = { block: { apiKey: 'secret', title: 'public' } }
  const rDirect = redactDirect(restored as Schema<never>, payload)
  const rBarrel = redactBarrel(restored as Schema<never>, payload)

  trace(c, 1, 'line67_volatile_roundtrip_direct_vs_barrel', {
    restored_block_type: restored.dict?.block?.type,
    restored_apikey_role: restored.dict?.block?.dict?.apiKey?.meta.role,
    direct_res: rDirect,
    barrel_eq_direct: JSON.stringify(rBarrel) === JSON.stringify(rDirect),
    barrel_same_fn: redactBarrel === redactDirect,
  })

  casePass(c)
}

assert.equal(typeof redactDirect, 'function')
assert.equal(redactBarrel, redactDirect)
runCase1()
runCase2()
runCase3()
runCase4()
console.log('ALL_SPEC_PASS|4')
