import assert from 'node:assert/strict'
import { Context } from '@deepseek-ai/cordis'
import {
  bindTypertRemote,
  createTypertRemoteInfo,
  isRemoteJsonValue,
  isRemoteUplinkItem,
  isTypertOwnedValue,
  isTypertRemoteMethod,
  isTypertRemoteSegment,
  principalOf,
  Remote,
  RemoteError,
  remoteErrorOf,
  remoteMethods,
  RemoteScope,
  TYPERT_OWNED_VALUE,
  typertOwnedValue,
  TypertRemoteService,
  type InvocationDescriptor,
  type TypertRemoteCodecSpec,
  type TypertRemoteSpec,
} from '@deepseek-ai/dsh-typert-protocol'

const rawStdoutLog = console.log.bind(console)

function trace(c: string, step: number, op: string, payload: Record<string, unknown>): void {
  rawStdoutLog(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string): void {
  rawStdoutLog(`CASE_PASS|${c}`)
}

function expectThrows(fn: () => unknown): string {
  try {
    fn()
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
  assert.fail('expected call to throw')
}

function methodContext<This extends object>(
  name: string,
  initializers: Array<(this: This) => void>,
): ClassMethodDecoratorContext<This, (this: This, ...args: unknown[]) => unknown> {
  return {
    kind: 'method',
    name,
    static: false,
    private: false,
    metadata: {},
    access: {
      has: object => name in object,
      get: object => (object as Record<string, unknown>)[name] as (this: This, ...args: unknown[]) => unknown,
    },
    addInitializer: (initializer) => { initializers.push(initializer) },
  }
}

function case1(): void {
  const c = 'case_1_v01_error_owned_value_and_principal'

  const err = new RemoteError('gateway/bad-request', 'request timed out', {
    issues: [],
  })
  assert.equal(err instanceof Error, true)
  assert.equal(err instanceof RemoteError, true)
  const identified = remoteErrorOf(err)
  assert.equal(identified?.code, 'gateway/bad-request')
  const crossRealm = remoteErrorOf({ isDSHRemoteError: true, code: 'gateway/cancelled', message: 'aborted', details: {} })
  assert.equal(crossRealm?.code, 'gateway/cancelled')
  const invalidErr = remoteErrorOf({ isDSHRemoteError: 'yes', code: 'gateway/bad-request' })
  assert.equal(invalidErr, undefined)
  assert.equal(remoteErrorOf(null), undefined)

  let releaseCount = 0
  const owned = typertOwnedValue({ item: 42 }, () => { releaseCount += 1 })
  const ownedMarker = owned[TYPERT_OWNED_VALUE] === true && isTypertOwnedValue(owned)
  const nonOwnedFalse = isTypertOwnedValue({ [TYPERT_OWNED_VALUE]: false })
  owned[Symbol.dispose]()
  owned[Symbol.dispose]()
  owned[Symbol.dispose]()
  assert.equal(releaseCount, 1)

  trace(c, 1, 'remoteError_and_ownedValue', {
    err_name: err.name,
    err_code: err.code,
    err_inst: err instanceof Error && err instanceof RemoteError,
    structural_code: crossRealm?.code ?? '',
    invalid_is_undef: invalidErr === undefined,
    owned_marker: ownedMarker,
    owned_val_item: owned.value.item,
    non_owned_false: nonOwnedFalse === false,
    dispose_releases: releaseCount,
  })

  const ownerInv = {
    id: 'inv-1',
    peer: { id: 'p1' as never, principal: { kind: 'owner' as const } },
    namespace: 'goals',
    method: 'run',
    signal: new AbortController().signal,
  }
  const remoteInv = {
    id: 'inv-2',
    peer: { id: 'p2' as never, principal: { kind: 'external-session' as never, deviceId: 'dev-9' } as never },
    namespace: 'goals',
    method: 'run',
    signal: new AbortController().signal,
  }
  const undefP = principalOf(undefined)
  const ownerP = principalOf(ownerInv as never)
  const remoteP = principalOf(remoteInv as never) as { kind: string; deviceId?: string } | undefined

  trace(c, 2, 'principalOf', {
    undef_is_undef: undefP === undefined,
    owner_is_undef: ownerP === undefined,
    remote_kind: remoteP?.kind ?? '',
    remote_device_id: remoteP?.deviceId ?? '',
  })
  casePass(c)
}

function case2(): void {
  const c = 'case_2_v02_json_value_and_uplink_item'

  const shared = { x: 1 }
  const diamond = { a: shared, b: shared }
  const nullProto = Object.create(null) as Record<string, unknown>
  nullProto.k = 'v'
  const extraArr = [1, 2] as unknown[] & { foo?: number }
  extraArr.foo = 1
  const cyc: Record<string, unknown> = {}
  cyc.self = cyc
  const symObj = { [Symbol('k')]: 1 }
  const nonEnumObj = {}
  Object.defineProperty(nonEnumObj, 'hidden', { enumerable: false, value: 1 })
  const customProto = Object.create({ inherited: 1 }) as object
  const arrayProtoObj = Object.create(Array.prototype) as object
  // eslint-disable-next-line no-sparse-arrays
  const sparseArr = [1, , 3]

  trace(c, 1, 'isRemoteJsonValue', {
    plain_ok: isRemoteJsonValue({ ok: true, count: 0, msg: 'hi', arr: [1, false, null, 'a'] }),
    diamond_ok: isRemoteJsonValue(diamond),
    null_proto_ok: isRemoteJsonValue(nullProto),
    neg_zero_false: isRemoteJsonValue(-0) === false,
    nan_false: isRemoteJsonValue(Number.NaN) === false,
    inf_false: isRemoteJsonValue(Number.POSITIVE_INFINITY) === false,
    nested_neg_zero_false: isRemoteJsonValue({ n: -0 }) === false,
    undef_elem_false: isRemoteJsonValue([1, undefined]) === false,
    sparse_false: isRemoteJsonValue(sparseArr) === false,
    array_proto_obj_false: isRemoteJsonValue(arrayProtoObj) === false,
    regexp_false: isRemoteJsonValue(/a/) === false,
    cycle_false: isRemoteJsonValue(cyc) === false,
    sym_key_false: isRemoteJsonValue(symObj) === false,
    non_enum_false: isRemoteJsonValue(nonEnumObj) === false,
    custom_proto_false: isRemoteJsonValue(customProto) === false,
    date_false: isRemoteJsonValue(new Date(0)) === false,
  })

  trace(c, 2, 'isRemoteUplinkItem', {
    top_undef_ok: isRemoteUplinkItem(undefined),
    obj_ok: isRemoteUplinkItem({ ok: 1 }),
    nested_undef_false: isRemoteUplinkItem([undefined]) === false,
    nan_false: isRemoteUplinkItem(Number.NaN) === false,
    neg_zero_false: isRemoteUplinkItem(-0) === false,
  })
  casePass(c)
}

function case3(): void {
  const c = 'case_3_v03_remote_info_lazy_input_and_invoke'

  let specMethodsGets = 0
  let codecCreates = 0
  let strictCodecCreates = 0
  let missingSchemaReads = 0

  const makeCodec = (tag: string, hasSchema: boolean, isStrict = false): TypertRemoteCodecSpec => {
    const codec: Record<string, unknown> = {
      mode: 'strict',
      typeSymbol: tag,
      create: () => {
        if (isStrict) strictCodecCreates += 1
        else codecCreates += 1
        return {
          tag,
          optional: () => ({ tag, opt: true }),
          nonoptional: () => ({ tag, opt: false }),
        }
      },
      decode: (raw: unknown) => raw,
      encode: (val: unknown) => val,
    }
    if (hasSchema) {
      codec.jsonSchema = { type: 'string' }
    } else {
      Object.defineProperty(codec, 'jsonSchema', {
        enumerable: true,
        configurable: true,
        get() {
          missingSchemaReads += 1
          return undefined
        },
      })
    }
    return codec as unknown as TypertRemoteCodecSpec
  }

  const fakeZod = {
    strictObject(shape: Record<string, unknown>) {
      return { kind: 'strictObject', shape }
    },
  } as never

  const rawMethods = {
    'goals/create': {
      mode: 'unary' as const,
      invocation: { kind: 'direct' as const },
      cancellation: { kind: 'abort-signal' as const },
      parameters: [
        {
          name: 'title',
          source: 'json' as const,
          optional: false,
          acceptsUndefined: false,
          description: 'Goal title',
          codec: makeCodec('loose-title', false),
          strictCodec: makeCodec('strict-title', true, true),
        },
        {
          name: 'noteArg',
          wire: 'note',
          source: 'json' as const,
          optional: true,
          acceptsUndefined: true,
          codec: makeCodec('loose-note', true),
          strictCodec: makeCodec('strict-note', true, true),
        },
      ],
      result: {
        mode: 'strict' as const,
        typeSymbol: 'string',
        create: () => ({}) as never,
        decode: (v: unknown) => v,
        encode: (v: unknown) => v,
        description: 'Created goal id',
        jsonSchema: { type: 'string' },
      },
      loc: { file: 'goals.ts', line: 10, column: 2 },
    },
    'goals/watch': {
      mode: 'unary' as const,
      invocation: { kind: 'context' as const, context: 'metaFixture' },
      parameters: [],
      result: makeCodec('ctx-res', true),
      loc: { file: 'goals.ts', line: 20, column: 2 },
    },
  }

  const spec = {
    package: '@test/demo',
    get methods() {
      specMethodsGets += 1
      return rawMethods
    },
  } as unknown as TypertRemoteSpec

  const info = createTypertRemoteInfo(spec, fakeZod)
  const protoNotObj = Object.getPrototypeOf(info) !== Object.prototype
  const pkg = info.package
  const lazyBefore = specMethodsGets

  const d0 = info.descriptors[0]!
  const d1 = info.descriptors[1]!
  const getsAfter = specMethodsGets
  assert.equal(info.descriptors.length, 2)

  const method = info.methods['goals/create']!
  assert.equal(method, d0)
  const inDefault = method.input()
  const inLoose = method.input({ strict: false })
  const inStrict = method.input({ strict: true })
  const inStrict2 = method.input({ strict: true })

  assert.equal(codecCreates, 0)
  assert.equal(strictCodecCreates, 0)
  assert.equal(missingSchemaReads, 0)

  const strictCreatesBeforeBuild = strictCodecCreates
  const built = inStrict.create() as unknown as { kind: string; shape: Record<string, { opt: boolean }> }
  const builtAgain = inStrict.create()
  assert.equal(built, builtAgain)
  assert.equal(strictCodecCreates, 2)
  const strictCreatesAfterTwoCalls = strictCodecCreates

  const resDesc = String((d0.result.jsonSchema as { description?: unknown } | undefined)?.description ?? '')
  const missingErr = inDefault.jsonSchemaError ?? ''

  trace(c, 1, 'remoteInfo_lazy_and_cache', {
    proto_not_obj: protoNotObj,
    pkg,
    lazy_gets_before_desc: lazyBefore,
    gets_after_desc: getsAfter,
    desc_count: info.descriptors.length,
    is_direct_method: isTypertRemoteMethod(method as InvocationDescriptor),
    is_ctx_not_method: isTypertRemoteMethod(d1),
    non_strict_cached: inDefault === inLoose,
    strict_differs: inDefault !== inStrict,
    strict_cached: inStrict === inStrict2,
    strict_creates_before_build: strictCreatesBeforeBuild,
    strict_creates_after_two_calls: strictCreatesAfterTwoCalls,
    title_opt: built.shape.title!.opt,
    note_opt: built.shape.note!.opt,
    res_desc: resDesc,
    missing_schema_err: missingErr,
  })

  let capturedLen = 0
  const fakeRemote = {
    goals: {
      create(a: string, b: string | undefined, sig: unknown) {
        capturedLen = arguments.length
        return `created:${a}:${b ?? 'none'}:${String(sig)}`
      },
    },
  } as never
  const invokeResult = method.invoke(fakeRemote, { note: 'n1', title: 't1' }, 'sig-9' as never)

  trace(c, 2, 'remoteInfo_invoke', {
    invoke_result: String(invokeResult),
    arg_count: capturedLen,
  })
  casePass(c)
}

function case4(): void {
  const c = 'case_4_v04_decorators_bindings_and_invocation_accessor'

  const segValid = isTypertRemoteSegment('goals') && isTypertRemoteSegment('a.b_c$1-d')
  const segDotFalse = isTypertRemoteSegment('.') === false && isTypertRemoteSegment('..') === false && isTypertRemoteSegment('') === false
  const segSlashFalse = isTypertRemoteSegment('a/b') === false && isTypertRemoteSegment('a b') === false

  const readerFn = (id: string) => id
  class Svc {
    run(): void {}
    follow(): void {}
    scoped(): void {}
    guarded(): void {}
  }
  const initializers: Array<(this: Svc) => void> = []
  Remote('execute')(
    Reflect.get(Svc.prototype, 'run') as (this: Svc, ...args: unknown[]) => unknown,
    methodContext('run', initializers),
  )
  Remote<Svc, unknown[], unknown>({ mode: 'stream' })(
    Reflect.get(Svc.prototype, 'follow') as (this: Svc, ...args: unknown[]) => unknown,
    methodContext('follow', initializers),
  )
  RemoteScope('metaFixture' as never, 'inspect')(
    Reflect.get(Svc.prototype, 'scoped') as (this: Svc, ...args: unknown[]) => unknown,
    methodContext('scoped', initializers),
  )
  RemoteScope('metaFixture' as never, { resources: { doc: readerFn } } as never)(
    Reflect.get(Svc.prototype, 'guarded') as (this: Svc, ...args: unknown[]) => unknown,
    methodContext('guarded', initializers),
  )
  const svc = new Svc()
  for (const init of initializers) init.call(svc)

  const descProp = Object.getOwnPropertyDescriptor(Svc.prototype, '@deepseek-ai/dsh-typert-protocol/remote-methods')
  assert.ok(descProp !== undefined)
  const markers = remoteMethods(svc)

  const idemInits: Array<(this: Svc) => void> = []
  Remote('execute')(
    Reflect.get(Svc.prototype, 'run') as (this: Svc, ...args: unknown[]) => unknown,
    methodContext('run', idemInits),
  )
  idemInits[0]!.call(svc)
  const idempotentOk = remoteMethods(svc).length === 4

  const confInits: Array<(this: Svc) => void> = []
  Remote('other')(
    Reflect.get(Svc.prototype, 'run') as (this: Svc, ...args: unknown[]) => unknown,
    methodContext('run', confInits),
  )
  const confErr = expectThrows(() => confInits[0]!.call(svc))

  trace(c, 1, 'decorators_and_descriptor', {
    seg_valid: segValid,
    seg_dot_false: segDotFalse,
    seg_slash_false: segSlashFalse,
    desc_cfg: descProp.configurable === true,
    desc_enum: descProp.enumerable === false,
    desc_writable: descProp.writable === false,
    desc_version: (descProp.value as { version: number }).version,
    marker_count: markers.length,
    m0_export: markers[0]?.exportName ?? '',
    m1_mode: markers[1]?.mode ?? '',
    m2_ctx: markers[2]?.invocation.kind === 'context' ? markers[2].invocation.context : '',
    m3_has_reader: typeof markers[3]?.resources?.doc === 'function',
    idempotent_ok: idempotentOk,
    conflict_threw: confErr.includes('conflicting invocation markers'),
  })

  const root = new Context()
  class DemoRemoteService extends TypertRemoteService {
    constructor(ctx: Context) {
      super(ctx, 'goals', { namespace: 'rpc.goals' })
    }
  }
  const inst = new DemoRemoteService(root)
  const invValue = (root as unknown as { invocation: unknown }).invocation
  const rootHasInvProp = Object.hasOwn(root.reflect.props, 'invocation')

  const plainTarget = { ctx: {} }
  const plainBound = bindTypertRemote(plainTarget, 'plain')
  const plainNoInv = !Object.hasOwn(plainTarget.ctx, 'invocation') && plainBound.namespace === 'plain'

  const badKeyMsg = expectThrows(() => bindTypertRemote({}, ''))
  const badNsMsg = expectThrows(() => bindTypertRemote({}, 'goals', { namespace: 'api/goals' }))

  trace(c, 2, 'bindTypertRemote_and_TypertRemoteService', {
    root_has_inv_prop: rootHasInvProp,
    invocation_outside_undef: invValue === undefined,
    bound_key: inst.typertRemote.serviceKey,
    bound_ns: inst.typertRemote.namespace,
    plain_no_inv: plainNoInv,
    bad_key_threw: badKeyMsg.includes('service key'),
    bad_ns_threw: badNsMsg.includes('namespace'),
  })
  casePass(c)
}

case1()
case2()
case3()
case4()
rawStdoutLog('ALL_SPEC_PASS|4')
