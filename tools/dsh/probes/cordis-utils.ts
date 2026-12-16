import {
  DisposableList,
  symbols,
  isConstructor,
  joinPrototype,
  isObject,
  getPropertyDescriptor,
  getTraceable,
  withProps,
  createCallable,
  composeError,
  buildOuterStack,
} from './rc/vendor/cordis/src/utils.ts'

function trace(caseName: string, step: number, op: string, payload: Record<string, unknown>) {
  console.log('TRACE|' + JSON.stringify({ case: caseName, step, op, ...payload }))
}

function casePass(caseName: string) {
  console.log('CASE_PASS|' + caseName)
}

function runCase1() {
  const c = 'case_1_v01_disposable_list_and_symbols'
  const dl = new DisposableList<{ tag: string }>()
  const o1 = { tag: 'o1' }
  const o2 = { tag: 'o2' }
  const o3 = { tag: 'o3' }

  const d1 = dl.push(o1)
  const d2 = dl.push(o2)
  const _d3 = dl.push(o1)
  const lenAfterPush = dl.length

  const delFirst = dl.delete(o1)
  const delSecond = dl.delete(o1)
  const lenAfterDelete = dl.length

  const dispA = d2()
  const dispB = d2()
  const lenAfterD2 = dl.length

  dl.push(o3)
  const iterTags = [...dl].map((x) => x.tag)
  const inspectTags = dl[Symbol.for('nodejs.util.inspect.custom')]().map((x) => x.tag)
  const clearedTags = dl.clear().map((x) => x.tag)
  const lenAfterClear = dl.length

  let nonWeakThrew = false
  try {
    dl.push(123 as any)
  } catch (err) {
    if (err instanceof TypeError) nonWeakThrew = true
  }
  void d1

  trace(c, 1, 'disposable_list', {
    len_after_push: lenAfterPush,
    del_first: delFirst,
    del_second: delSecond,
    len_after_delete: lenAfterDelete,
    disp_a: dispA,
    disp_b: dispB,
    len_after_d2: lenAfterD2,
    iter_tags: iterTags,
    inspect_tags: inspectTags,
    cleared_tags: clearedTags,
    len_after_clear: lenAfterClear,
    non_weak_threw: nonWeakThrew,
  })

  const expectedKeys = [
    'shadow', 'caller', 'receiver', 'original', 'metadata', 'initHooks', 'checkProto',
    'effect', 'filter', 'isolate', 'intercept',
    'init', 'check', 'config', 'invoke', 'extend', 'tracker', 'resolveConfig',
  ] as const
  const symMatch = expectedKeys.every((k) => symbols[k] === Symbol.for(`cordis.${k}`))
  trace(c, 2, 'symbols', {
    count: Object.keys(symbols).length,
    sym_match: symMatch,
    shadow_desc: symbols.shadow.description,
    resolve_desc: symbols.resolveConfig.description,
  })

  casePass(c)
}

function runCase2() {
  const c = 'case_2_v02_constructors_objects_and_prototypes'
  function regularFn() {}
  class SampleClass {}
  const arrowFn = () => {}
  async function asyncFn() {}
  function* genFn() {}
  const asyncGenFn = async function* () {}
  function noProtoFn() {}
  Object.defineProperty(noProtoFn, 'prototype', { value: undefined })
  const proxiedRegular = new Proxy(regularFn, {})
  const proxiedGen = new Proxy(genFn, {})

  trace(c, 1, 'is_object_and_is_constructor', {
    obj_undef: Boolean(isObject(undefined)),
    obj_null: Boolean(isObject(null)),
    obj_bool: Boolean(isObject(false)),
    obj_num: Boolean(isObject(0)),
    obj_str: Boolean(isObject('')),
    obj_sym: Boolean(isObject(Symbol('s'))),
    obj_plain: Boolean(isObject({})),
    obj_arr: Boolean(isObject([])),
    obj_fn: Boolean(isObject(regularFn)),
    ctor_regular: isConstructor(regularFn),
    ctor_class: isConstructor(SampleClass),
    ctor_arrow: isConstructor(arrowFn),
    ctor_async: isConstructor(asyncFn),
    ctor_gen: isConstructor(genFn),
    ctor_async_gen: isConstructor(asyncGenFn),
    ctor_no_proto: isConstructor(noProtoFn),
    ctor_proxy_reg: isConstructor(proxiedRegular),
    ctor_proxy_gen: isConstructor(proxiedGen),
  })

  const s1 = Symbol('s1')
  class BaseProto {
    methodBase() { return 'base' }
  }
  Object.defineProperty(BaseProto.prototype, 'hidden', { value: 'secret', enumerable: false, writable: true, configurable: true })
  let backing = 10
  Object.defineProperty(BaseProto.prototype, 'computed', {
    get() { return backing + 5 },
    set(v: number) { backing = v },
    enumerable: true,
    configurable: true,
  })
  Object.defineProperty(BaseProto.prototype, s1, { value: 'sym-val', enumerable: false, writable: false, configurable: true })

  class ChildProto extends BaseProto {
    methodChild() { return 'child' }
  }
  Object.defineProperty(ChildProto.prototype, 'ro', { value: 42, writable: false, enumerable: true, configurable: true })

  const proto2 = Object.create(null)
  proto2.fromProto2 = 'p2'

  const joined = joinPrototype(ChildProto.prototype, proto2)
  const dRo = getPropertyDescriptor(joined, 'ro')
  const dHidden = getPropertyDescriptor(joined, 'hidden')
  const dAcc = getPropertyDescriptor(joined, 'computed')
  const dSym = getPropertyDescriptor(joined, s1)
  const dP2 = getPropertyDescriptor(joined, 'fromProto2')
  const dMiss = getPropertyDescriptor(joined, 'missing')
  joined.computed = 99
  const accAfterSet = joined.computed

  trace(c, 2, 'join_prototype_and_descriptor', {
    ro_val: dRo?.value,
    ro_writable: dRo?.writable,
    ro_enum: dRo?.enumerable,
    hidden_val: dHidden?.value,
    hidden_enum: dHidden?.enumerable,
    acc_has_get: typeof dAcc?.get === 'function',
    acc_has_set: typeof dAcc?.set === 'function',
    acc_enum: dAcc?.enumerable,
    acc_after_set: accAfterSet,
    sym_val: dSym?.value,
    p2_val: dP2?.value,
    miss_is_undef: dMiss === undefined,
  })

  casePass(c)
}

function runCase3() {
  const c = 'case_3_v03_with_props_traceable_shadow_and_callable'

  class TargetWithCtor {
    a = 1
    b = 2
  }
  const origTarget = new TargetWithCtor()
  const propsOverlay = { a: 100, extra: 7, constructor: function FakeCtor() {} }
  const wrappedSame = withProps(origTarget, undefined)
  const wp = withProps(origTarget, propsOverlay)
  const readA = wp.a
  const readB = wp.b
  const readExtra = wp.extra
  const ctorSameTarget = wp.constructor === TargetWithCtor
  wp.a = 200
  wp.b = 300

  trace(c, 1, 'with_props', {
    falsy_identity: wrappedSame === origTarget,
    read_a: readA,
    read_b: readB,
    read_extra: readExtra,
    ctor_passthrough: ctorSameTarget,
    overlay_a_after: propsOverlay.a,
    target_a_unchanged: origTarget.a,
    target_b_after: origTarget.b,
  })

  // Shadow & traceable tests
  const useCtx: any = { tag: 'use', extend(meta: any) { return Object.assign(Object.create(useCtx), meta) }, reflect: { props: { 'svc.assocProp': true } }, ['svc.assocProp']: 'via-assoc' }
  const defCtx: any = { tag: 'def', extend(meta: any) { return Object.assign(Object.create(defCtx), meta) }, reflect: { props: {} } }
  const shadowCarrier = Object.assign(Object.create(useCtx), { [symbols.shadow]: defCtx })

  const shadowedValue = Object.assign(Object.create(defCtx), { [symbols.shadow]: defCtx })
  const unwrappedShadow = getTraceable(useCtx, shadowedValue)

  const subTarget: any = { ctx: defCtx, [symbols.tracker]: { property: 'ctx' }, val: 55 }
  const svcTarget: any = {
    ctx: defCtx,
    [symbols.tracker]: { property: 'ctx', associate: 'svc', noShadow: false },
    num: 12,
    sub: subTarget,
    method(this: any) {
      return {
        callerTag: this.ctx[symbols.shadow]?.tag ?? null,
        protoTag: Object.getPrototypeOf(this.ctx)?.tag ?? null,
        nested: { ctx: this.ctx, [symbols.tracker]: { property: 'ctx', noShadow: true }, ok: true },
      }
    },
    get assocProp() { return 'direct' },
  }

  const traced = getTraceable(shadowCarrier, svcTarget)
  const origMatch = traced[symbols.original] === svcTarget
  const callerMatch = traced[symbols.caller] === defCtx
  const propMatch = traced.ctx === useCtx
  const setOrigOk = Reflect.set(traced, symbols.original, {})
  const setCallerOk = Reflect.set(traced, symbols.caller, {})
  const setPropOk = Reflect.set(traced, 'ctx', {})
  const subTraced = traced.sub
  const subCtxMatch = subTraced.ctx === useCtx
  const assocRead = traced.assocProp
  const methodRes = traced.method()
  const methodCallerTag = methodRes.callerTag
  const methodProtoTag = methodRes.protoTag

  const callableProto = { ping() { return 'pong' } }
  const callable = createCallable('myCallable', callableProto, { property: 'ctx', noShadow: true })
  callable.ctx = useCtx
  callable[symbols.invoke] = function (this: any, x: number) {
    return `${this[symbols.caller].tag}:${this.ctx.tag}:${x}:${this[symbols.original].name}`
  }
  const callOut = callable(9)

  trace(c, 2, 'traceable_shadow_and_callable', {
    non_obj_ret: getTraceable(useCtx, 42),
    unwrapped_is_def: unwrappedShadow === defCtx,
    orig_match: origMatch,
    caller_match: callerMatch,
    prop_match: propMatch,
    set_guards: [setOrigOk, setCallerOk, setPropOk],
    sub_ctx_match: subCtxMatch,
    assoc_read: assocRead,
    method_caller_tag: methodCallerTag,
    method_proto_tag: methodProtoTag,
    callable_name: callable.name,
    callable_ping: callable.ping(),
    call_out: callOut,
  })

  casePass(c)
}

function runCase4() {
  const c = 'case_4_v04_stack_splicing_and_compose_error'

  let malformedStr = ''
  try {
    composeError(() => {
      throw 'boom-str'
    }, () => ['    at outer1 (app:1:1)', '    at outer2 (app:2:2)'])
  } catch (e: any) {
    malformedStr = String(e.stack)
  }

  let malformedNum = ''
  try {
    composeError(() => {
      throw 42
    }, () => ['    at outer1 (app:1:1)'])
  } catch (e: any) {
    malformedNum = String(e.stack)
  }

  let anonSpliced = ''
  try {
    composeError((info) => {
      info.error = { stack: 'Error\n    at frame0 (x:1:1)\n    at marker (x:2:2)' } as Error
      const err = new Error('inner-fail')
      err.stack = [
        'Error: inner-fail',
        '    at deep (a:1:1)',
        '    at pre1 (<anonymous>)',
        '    at pre2 (<anonymous>)',
        '    at pre3 (<anonymous>)',
        '    at marker (x:2:2)',
        '    at oldTail (x:9:9)',
      ].join('\n')
      throw err
    }, () => ['    at outerA (o:1:1)', '    at outerB (o:2:2)'])
  } catch (e: any) {
    anonSpliced = String(e.stack)
  }

  let unmatchedStack = ''
  try {
    composeError((info) => {
      info.error = { stack: 'Error\n    at frame0 (x:1:1)\n    at notFound (x:2:2)' } as Error
      const err = new Error('untouched')
      err.stack = 'Error: untouched\n    at keepMe (k:1:1)'
      throw err
    }, () => ['    at outerA (o:1:1)'])
  } catch (e: any) {
    unmatchedStack = String(e.stack)
  }

  trace(c, 1, 'sync_handle_error_splicing', {
    malformed_str: malformedStr,
    malformed_num: malformedNum,
    anon_spliced: anonSpliced,
    unmatched_stack: unmatchedStack,
  })

  // Async rejection splicing + buildOuterStack
  let asyncErrStack = ''
  const fakePromise = {
    then(_onOk: any, onRejected: any) {
      try {
        const err = new Error('async-boom')
        err.stack = 'Error: async-boom\n    at work (w:1:1)\n    at a (<anonymous>)\n    at asyncMarker (m:2:2)\n    at old (m:9:9)'
        onRejected(err)
      } catch (e: any) {
        return { caught: e }
      }
    },
  }
  const asyncRes: any = composeError((info) => {
    info.error = { stack: 'Error\n    at f0 (m:1:1)\n    at asyncMarker (m:2:2)' } as Error
    return fakePromise
  }, () => ['    at outerAsync (oa:1:1)'])
  asyncErrStack = String(asyncRes.caught.stack)

  function helper0() { return buildOuterStack(0)() }
  function helper1() { return buildOuterStack(1)() }
  const s0 = helper0()
  const s1 = helper1()

  trace(c, 2, 'async_splice_and_build_outer_stack', {
    async_err_stack: asyncErrStack,
    outer_diff_is_one: s0.length >= 1 && s0.length - s1.length === 1,
  })

  casePass(c)
}

runCase1()
runCase2()
runCase3()
runCase4()
console.log('ALL_SPEC_PASS|4')
