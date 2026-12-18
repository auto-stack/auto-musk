import { createRequire } from 'node:module'
import Schema from '@deepseek-ai/schemastery'
import { isNativeConfigSchema } from './rc/packages/boot/app-boot/src/config-schema/native.ts'
import { createPatternCheck } from './rc/packages/boot/app-boot/src/config-schema/pattern.ts'
import {
  createConfigProjector,
  LOADER_EXPRESSION_SCHEMA,
  type ConfigProjection,
} from './rc/packages/boot/app-boot/src/config-schema/projector.ts'
import { buildConfigSchemaDocument } from './rc/packages/boot/app-boot/src/config-schema/document.ts'
import type {
  CollectedConfigEntry,
  ConfigSchemaDiagnostic,
  NativeConfigSchema,
} from './rc/packages/boot/app-boot/src/config-schema/types.ts'

const requireFromAppBoot = createRequire(new URL('./rc/packages/boot/app-boot/package.json', import.meta.url))
const { Ajv2020 } = requireFromAppBoot('ajv/dist/2020.js') as {
  new (opts: Record<string, unknown>): { compile(schema: unknown): (data: unknown) => boolean }
}
const rawStdoutLog = console.log.bind(console)
const validator = new Ajv2020({ strict: false, validateFormats: false, allErrors: false })

function trace(c: string, step: number, op: string, payload: Record<string, unknown>): void {
  rawStdoutLog(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string): void {
  rawStdoutLog(`CASE_PASS|${c}`)
}

function accepts(result: ConfigProjection, input: unknown): boolean {
  const validate = validator.compile({
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $defs: {
      ...result.definitions,
      loaderExpression: LOADER_EXPRESSION_SCHEMA,
    },
    allOf: [result.schema],
  })
  return Boolean(validate(input))
}

function acceptsDoc(doc: Record<string, unknown>, input: unknown): boolean {
  const validate = validator.compile(doc)
  return Boolean(validate(input))
}

function acceptsPatch(doc: Record<string, unknown>, input: unknown): boolean {
  const defs = (doc.$defs ?? {}) as Record<string, unknown>
  const validate = validator.compile({
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $defs: defs,
    $ref: '#/$defs/patchList',
  })
  return Boolean(validate(input))
}

async function runCase1(): Promise<void> {
  const c = 'case_1_v01_native_and_pattern_portability'
  const fnNative = Object.assign(() => {}, { type: 'any', meta: {} })
  Reflect.set(fnNative, Symbol.for('schemastery'), true)
  const badMeta = Object.assign({}, { type: 'string', meta: null })
  Reflect.set(badMeta, Symbol.for('schemastery'), true)
  const badType = Object.assign({}, { type: 1, meta: {} })
  Reflect.set(badType, Symbol.for('schemastery'), true)
  const fnMeta = Object.assign({}, { type: 'string', meta: () => {} })
  Reflect.set(fnMeta, Symbol.for('schemastery'), true)

  const candidates: unknown[] = [
    null,
    {},
    { type: 'string', meta: {} },
    Schema.string(),
    Schema.lazy(() => Schema.number()),
    fnNative,
    badMeta,
    badType,
    fnMeta,
  ]
  const nativeResults = candidates.map(item => isNativeConfigSchema(item))
  trace(c, 1, 'native_checks', { results: nativeResults })

  const portable = await createPatternCheck()
  const cases: Array<[string, string | undefined]> = [
    ['^[A-Za-z0-9_-]{1,32}$', ''],
    ['^https?:\\/\\/\\S+$', ''],
    ['\\S', ''],
    ['^.$', ''],
    ['\\uD83D', ''],
    ['\\a', ''],
    ['\\p{Letter}', ''],
    ['^.$', 'u'],
    ['\\a', 'u'],
    ['^[a-z]+$', 'i'],
    ['\\S+\\S+', ''],
    ['(?:abc)', ''],
    ['[\\uD7ff-\\uE000]', ''],
    ['[\\uE000-\\uF000]', ''],
    ['.', ''],
    ['[^x]', ''],
    ['^\\d+\\s\\w+$', ''],
    ['a?', ''],
    ['(?=a)a', ''],
    ['\\bfoo\\b', ''],
    ['a.*\\B', ''],
    ['a.+\\B', ''],
    ['a\\D*\\B', ''],
    ['a\\W+\\B', ''],
    ['a.*\\b', ''],
    ['\\p{Dash}', 'u'],
    ['\\p{gc=Invalid}', 'u'],
    ['plain', undefined],
  ]
  const patResults = cases.map(([src, flg]) => flg === undefined ? portable(src) : portable(src, flg))
  trace(c, 2, 'pattern_matrix', { count: patResults.length, results: patResults })
  casePass(c)
}

async function runCase2(): Promise<void> {
  const c = 'case_2_v02_projector_primitives_containers_and_constants'
  const project = await createConfigProjector()
  const p = (s: Schema) => project(s as unknown as NativeConfigSchema, 'test')

  const omissionRows: Array<[string, Schema]> = [
    ['opt_str', Schema.string()],
    ['req_str', Schema.string().required()],
    ['req_def', Schema.string().required().default('fallback')],
    ['def_num', Schema.number().default(3)],
    ['bad_def', Schema.number().default('invalid' as never)],
    ['imp_obj', Schema.object({ token: Schema.string().required() })],
    ['arr_req', Schema.array(String).min(1)],
    ['union_req', Schema.union([Schema.object({ token: Schema.string().required() })])],
    ['rem_arr', Schema.array(String).min(1).extra('default', undefined)],
    ['never_opt', Schema.never()],
    ['never_req', Schema.never().required()],
    ['null_const_req', Schema.const(null).required()],
    ['null_const', Schema.const(null)],
    ['undef_const', Schema.const(undefined)],
    ['undef_const_req', Schema.const(undefined).required()],
  ]
  const omissionSummary = omissionRows.map(([label, schema]) => {
    const r = p(schema)
    return {
      label,
      am: r.acceptsMissing,
      nullOk: accepts(r, null),
      limCount: r.limitations.length,
    }
  })

  const unionOverlap = p(Schema.union([
    Schema.object({ command: Schema.string().required(), transport: Schema.const('stdio') }),
    Schema.object({ url: Schema.string().required(), transport: Schema.const('http') }),
  ]))
  const stepInt = p(Schema.number().min(1).max(10).step(1))
  const stepNeg = p(Schema.number().step(-2).min(0))
  const stepFrac = p(Schema.number().step(0.1))
  const strMax = p(Schema.string().max(4))
  const infMin = Schema.number()
  infMin.meta.min = Infinity
  const infMinR = p(infMin)
  const inertMaxR = p(Schema.number().max(Infinity))
  const steppedNegInf = Schema.number().min(-Infinity).step(2)
  const steppedNegInfR = p(steppedNegInf)

  trace(c, 1, 'projection_core_matrix', {
    omissions: omissionSummary,
    unionChecks: [
      accepts(unionOverlap, { command: 'server', url: 'https://example.com' }),
      JSON.stringify(unionOverlap.schema).includes('oneOf'),
      JSON.stringify(unionOverlap.schema).includes('first-success'),
    ],
    numStrChecks: [
      accepts(stepInt, 2),
      accepts(stepInt, 1.5),
      accepts(stepInt, 11),
      accepts(stepNeg, 4),
      stepFrac.limitations.length > 0,
      accepts(strMax, 'abcde'),
      accepts(strMax, '😀😀😀'),
      infMinR.limitations.length > 0 && accepts(infMinR, 3) && !accepts(infMinR, 'x'),
      inertMaxR.limitations.length === 0,
      steppedNegInfR.limitations.some(x => x.includes('non-finite min')),
    ],
  })

  const objConst = p(Schema.const({ value: 1, nullable: null }))
  const nullishConst = p(Schema.const({ nested: { x: undefined }, values: [undefined] }))
  const protoVal = JSON.parse('{"__proto__":{}}') as Record<string, unknown>
  const protoDefault = p(Schema.const({}).default(protoVal))
  const emptyObjConst = p(Schema.const({}))
  const namedToString = p(Schema.const({ toString: null }))

  const cycle: Record<string, unknown> = {}
  cycle.self = cycle
  const cycleR = p(Schema.string().extra('default', cycle))
  const nonJsonR = p(Schema.string().extra('default', Infinity))
  const throwObj = {
    get field() {
      throw 'annotation getter failed'
    },
  }
  const throwDefaultR = p(Schema.string().extra('default', throwObj))
  const throwConstR = p(Schema.const(throwObj))
  let locCalled = false
  const locSchema = Schema.string()
  Object.defineProperty(locSchema.meta, 'description', { value: { en: () => { locCalled = true } }, enumerable: true })
  const locR = p(locSchema)
  const metaField = Schema.string().default('value').description('Field label').role('custom', {
    render: () => { throw new Error('DO_NOT_CALL_RENDER') },
  })
  const metaObjR = p(Schema.object({ field: metaField }))

  trace(c, 2, 'constants_and_annotations', {
    constChecks: [
      accepts(objConst, { value: { __jsExpr: '1' }, nullable: null }),
      accepts(objConst, { value: 2, nullable: null }),
      accepts(objConst, { value: 1, nullable: null, extra: 1 }),
      accepts(objConst, { value: 1, extra: { __jsExpr: 'ctx.optional' } }),
      accepts(nullishConst, { nested: {}, values: [null], extra: null }),
      accepts(nullishConst, { nested: {}, values: [] }),
      accepts(protoDefault, protoVal),
      protoDefault.acceptsMissing,
      emptyObjConst.limitations.length > 0,
      accepts(namedToString, {}),
      accepts(namedToString, { toString: null }),
    ],
    annotationChecks: [
      cycleR.acceptsMissing,
      cycleR.limitations.some(x => x.includes('cycle')),
      nonJsonR.acceptsMissing,
      nonJsonR.limitations.some(x => x.includes('default: annotation omitted')),
      throwDefaultR.limitations.some(x => x.includes('annotation getter failed')),
      throwConstR.limitations.some(x => x.includes('annotation getter failed')),
      !locCalled && locR.limitations.some(x => x.includes('description: annotation omitted')),
      metaObjR.acceptsMissing === true && accepts(metaObjR, {}) && !accepts(metaObjR, { field: 3 }),
      JSON.stringify(metaObjR.schema).includes('Field label') && JSON.stringify(metaObjR.schema).includes('custom'),
    ],
  })
  casePass(c)
}

async function runCase3(): Promise<void> {
  const c = 'case_3_v03_projector_lazy_volatile_recursive_and_strict_dict'
  const project = await createConfigProjector()
  const p = (s: Schema) => project(s as unknown as NativeConfigSchema, 'test')

  let tfCalls = 0
  const tfCb = (v: unknown) => {
    tfCalls += 1
    return v
  }
  const tfR = p(Schema.transform(Schema.string().required(), tfCb).default('value'))

  const dictInner = Schema.dict(Schema.string(), Schema.union(['allowed']))
  const dictCombo = p(Schema.object({
    plain: dictInner,
    transformed: Schema.transform(dictInner, tfCb),
    throughUnion: Schema.transform(Schema.union([dictInner]), tfCb),
  }))

  const keyLoose = Schema.string().pattern(/^b$/).loose().default('b')
  const keyCollR = p(Schema.dict(Schema.number().required(), keyLoose))
  const passThroughDictR = p(Schema.transform(Schema.dict(Schema.number().required()), tfCb).required())

  const mutBranch = p(Schema.union([
    Schema.object({ x: Schema.transform(Schema.string(), tfCb), stop: Schema.never().required() }),
    Schema.object({ x: Schema.number().required() }),
  ]).required())
  const primBranch = p(Schema.union([Schema.transform(Schema.string(), tfCb), Schema.array(String)]).required())

  const wrappedNeverR = p(Schema.object({ never: Schema.transform(Schema.never(), tfCb) }))
  const wrappedStrR = p(Schema.transform(Schema.string(), tfCb))

  trace(c, 1, 'strict_dict_union_and_transform', {
    tfNotCalled: tfCalls === 0,
    tfAm: tfR.acceptsMissing,
    tfChecks: [accepts(tfR, 3), accepts(tfR, 'ok'), accepts(tfR, { __jsExpr: 'x' })],
    dictChecks: [
      accepts(dictCombo, { plain: { allowed: 'text' }, transformed: { other: 3 }, throughUnion: { other: 3 } }),
      accepts(dictCombo, { plain: { other: 'text' } }),
      dictCombo.limitations.some(x => x.includes('strict dictionary filtering')),
      accepts(keyCollR, { a: 1, b: 'bad' }),
      keyCollR.limitations.some(x => x.includes('key normalization')),
      accepts(passThroughDictR, { a: 1 }) && !accepts(passThroughDictR, { a: 'bad' }),
      !JSON.stringify(passThroughDictR).includes('dictionaryValidation'),
    ],
    unionChecks: [
      accepts(mutBranch, { x: 'text' }),
      accepts(mutBranch, null),
      mutBranch.limitations.some(x => x.includes('earlier union branches')),
      !primBranch.limitations.some(x => x.includes('earlier union branches')),
      accepts(primBranch, 'text') && accepts(primBranch, ['text']) && !accepts(primBranch, 3),
    ],
    nullDedupChecks: [
      accepts(wrappedNeverR, {}),
      accepts(wrappedNeverR, { never: null }),
      accepts(wrappedNeverR, { never: 1 }),
      accepts(wrappedStrR, null),
      wrappedStrR.limitations.some(x => x.includes('transform callback')),
    ],
  })

  const rec: Schema = Schema.lazy(() => Schema.object({ children: Schema.array(rec) }))
  const recR = p(rec)

  let buildCount = 0
  const sharedLazy = Schema.lazy(() => {
    buildCount += 1
    return buildCount === 1 ? Schema.string().required() : Schema.number().required()
  })
  const lazyChain = Schema.object({ a: Schema.lazy(() => sharedLazy), b: sharedLazy })
  const lazyChainR = p(lazyChain)

  const sharedNum = Schema.number()
  const metaPropR = p(Schema.object({ first: Schema.lazy(() => sharedNum).loose(), second: sharedNum }))

  const errors: string[] = []
  for (const [label, bad] of [
    ['vol_arr', Schema.array(Schema.string().volatile())],
    ['vol_nested', Schema.object({ nested: Schema.string().volatile() }).volatile()],
    ['vol_lazy', Schema.lazy(() => Schema.string().volatile())],
    ['missing_tuple', new Schema({ type: 'tuple' })],
  ] as Array<[string, Schema]>) {
    try {
      p(bad)
      errors.push(`${label}:NO_ERR`)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      errors.push(`${label}:${msg.includes('volatile fields') || msg.includes('schema')}`)
    }
  }
  const cycleLazy: Schema = Schema.lazy(() => cycleLazy)
  try {
    p(cycleLazy)
    errors.push('lazy_cycle:NO_ERR')
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    errors.push(`lazy_cycle:${msg.includes('lazy cycle has no concrete schema')}`)
  }

  const fnLazyInner = Object.assign(() => {}, {
    type: 'object',
    meta: {},
    dict: { token: Schema.string().required() },
  })
  Reflect.set(fnLazyInner, Symbol.for('schemastery'), true)
  const fnLazyWrapper = Schema.lazy(() => fnLazyInner as unknown as Schema)
  const fnLazyR = p(fnLazyWrapper)

  trace(c, 2, 'recursive_lazy_and_volatile', {
    recKeys: Object.keys(recR.definitions),
    recChecks: [
      accepts(recR, { children: [{ children: [] }] }),
      accepts(recR, { __jsExpr: 'ctx.root' }),
      accepts(recR, { children: [{ __jsExpr: 'ctx.child' }] }),
      accepts(recR, { children: [3] }),
      recR.limitations.some(x => x.includes('recursive default')),
      !Object.hasOwn(recR.definitions.testRecursive0 as object, 'anyOf'),
    ],
    sharedLazyBuildCount: buildCount,
    sharedLazyChecks: [
      accepts(lazyChainR, { a: 'x', b: 'y' }),
      accepts(lazyChainR, { a: 'x', b: 1 }),
    ],
    fnLazyChecks: [
      accepts(fnLazyR, {}),
      accepts(fnLazyR, { token: 'ok' }),
    ],
    metaPropChecks: [
      accepts(metaPropR, { first: 1, second: 'bad' }),
      metaPropR.limitations.some(x => x.includes('metadata propagation')),
    ],
    errors,
  })
  casePass(c)
}

async function runCase4(): Promise<void> {
  const c = 'case_4_v04_document_composition_entry_patch_and_diagnostics'
  const sharedReq = Schema.object({ token: Schema.string().required() }) as unknown as NativeConfigSchema
  const partialNum = Schema.number().step(0.5) as unknown as NativeConfigSchema
  const badVol = Schema.array(Schema.string().volatile()) as unknown as NativeConfigSchema
  const implA = Schema.object({ mode: Schema.const('a').required() }) as unknown as NativeConfigSchema
  const implB = Schema.object({ mode: Schema.const('b').required() }) as unknown as NativeConfigSchema

  const eGroup: CollectedConfigEntry = { path: '0', id: 'grp0', name: 'cordis:group', status: 'schema', tree: 'group' }
  const eInc: CollectedConfigEntry = { path: '0/0', id: 'inc0', name: 'cordis:include', status: 'schema', tree: 'include' }
  const eReq1: CollectedConfigEntry = { path: '1', id: 'auth1', name: 'plugin-auth', status: 'schema', native: sharedReq }
  const eReq2: CollectedConfigEntry = { path: '2', id: 'auth2', name: 'plugin-auth', status: 'schema', native: sharedReq }
  const ePart1: CollectedConfigEntry = { path: '3', id: 'part1', name: 'plugin-part', status: 'schema', native: partialNum }
  const ePart2: CollectedConfigEntry = { path: '4', id: 'part2', name: 'plugin-part', status: 'schema', native: partialNum }
  const eAbs: CollectedConfigEntry = { path: '5', id: 'abs1', name: 'plugin-absent', status: 'absent' }
  const eErr: CollectedConfigEntry = { path: '6', id: 'err1', name: 'plugin-err', status: 'schema', native: badVol }
  const eDup1: CollectedConfigEntry = { path: '7', id: 'dup1', name: 'plugin-dup', status: 'schema', native: implA }
  const eDup2: CollectedConfigEntry = { path: '8', id: 'dup2', name: 'plugin-dup', status: 'schema', native: implB }
  const eNameless: CollectedConfigEntry = { path: '9', id: 'anon1', status: 'absent' }

  const collected = [eGroup, eInc, eReq1, eReq2, ePart1, ePart2, eAbs, eErr, eDup1, eDup2, eNameless]
  const targets = new Map<string, CollectedConfigEntry>([
    ['auth1', eReq1],
    ['part1', ePart1],
    ['anon1', eNameless],
  ])
  const initialDiags: ConfigSchemaDiagnostic[] = [
    { level: 'warning', path: '6', message: 'pre-existing err1 warning' },
    { level: 'warning', message: 'global collection warning' },
    { level: 'warning', path: '1', message: 'pre-existing auth1 warning' },
  ]

  const dump = await buildConfigSchemaDocument('default', collected, targets, initialDiags)
  const meta = dump['x-cordis']

  trace(c, 1, 'document_composition', {
    profile: meta.profile,
    complete: meta.complete,
    patchSchema: dump['x-cordis'].patchSchema,
    entries: meta.entries,
    diagnostics: meta.diagnostics,
    defKeys: Object.keys(dump.$defs),
  })

  const dumpObj = dump as unknown as Record<string, unknown>
  const docChecks = [
    acceptsDoc(dumpObj, [{ name: 'plugin-auth', config: { token: 'ok' } }]),
    acceptsDoc(dumpObj, [{ name: 'plugin-auth' }]),
    acceptsDoc(dumpObj, [{ name: 'plugin-auth', disabled: true }]),
    acceptsDoc(dumpObj, [{ name: 'cordis:group', disabled: { __jsExpr: 'env.OFF' }, group: false }]),
    acceptsDoc(dumpObj, [{ name: 'cordis:group' }]),
    acceptsDoc(dumpObj, [{ name: 'plugin-dup', config: { mode: 'a' } }]),
    acceptsDoc(dumpObj, [{ name: 'plugin-dup', config: { mode: 'b' } }]),
    acceptsDoc(dumpObj, [{ name: 'plugin-dup', config: { mode: 'c' } }]),
    acceptsDoc(dumpObj, [{ name: 'unknown-plugin', anyExtra: 123 }]),
    acceptsPatch(dumpObj, [{ id: 'auth1', config: { token: 'next' } }]),
    acceptsPatch(dumpObj, [{ id: 'auth1', name: 'wrong-plugin', config: { token: 'next' } }]),
    acceptsPatch(dumpObj, [{ id: 'auth1', insert: [{ name: 'extra' }] }]),
  ]

  trace(c, 2, 'document_validation_and_x_cordis', { docChecks })
  casePass(c)
}

await runCase1()
await runCase2()
await runCase3()
await runCase4()
rawStdoutLog('ALL_SPEC_PASS|4')
