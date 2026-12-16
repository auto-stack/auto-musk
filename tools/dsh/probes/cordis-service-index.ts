import * as cordis from './rc/vendor/cordis/src/index.ts'
import {
  Context,
  Service,
  FiberState,
  Logger,
  LoggerLevel,
  symbols,
} from './rc/vendor/cordis/src/index.ts'

function trace(c: string, step: number, op: string, payload: Record<string, unknown>) {
  console.log(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string) {
  console.log(`CASE_PASS|${c}`)
}

async function drain() {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

async function runCase1() {
  const c = 'case_1_v01_service_provide_check_tracker_and_lifecycle'

  let rejectChecked = false
  class CheckedSvc extends Service {
    static provide = 'checkedSvc';
    [Service.check]() {
      return !rejectChecked
    }
  }
  class AutoProvSvc extends Service {
    static provide = 'autoProv'
  }

  const ctx1 = new Context() as any
  const ctx2 = ctx1.extend({})
  const s1 = new (CheckedSvc as any)(ctx2, 'explicitSvc')
  const tracker = s1[symbols.tracker]
  const regBefore = ctx2.get('explicitSvc') !== undefined
  const propCtxMatch = ctx2.explicitSvc !== undefined && ctx2.explicitSvc.ctx === ctx2

  const sAuto = new (AutoProvSvc as any)(ctx1, undefined)
  const autoName = sAuto.name
  const autoReg = ctx1.get('autoProv') !== undefined

  rejectChecked = true
  new (CheckedSvc as any)(ctx1, undefined)
  let depRan = 0
  const depFib = ctx1.inject(['checkedSvc'], () => {
    depRan += 1
  })
  await drain()
  const depBeforeNotify = depRan
  const stateBeforeNotify = depFib.state
  rejectChecked = false
  ctx1.reflect.notify(['checkedSvc'])
  await depFib
  const depAfterNotify = depRan
  const stateAfterNotify = depFib.state

  trace(c, 1, 'service_provide_check_tracker_and_dispose', {
    explicit_name: s1.name,
    ctx_match: s1.ctx === ctx2,
    tracker_assoc: tracker?.associate,
    tracker_prop: tracker?.property,
    reg_before: regBefore,
    prop_ctx_match: propCtxMatch,
    auto_name: autoName,
    auto_reg: autoReg,
    dep_before_notify: depBeforeNotify,
    state_before_notify: stateBeforeNotify,
    dep_after_notify: depAfterNotify,
    state_after_notify: stateAfterNotify,
  })

  const log: string[] = []
  class PluginSvc extends Service {
    static provide = 'pluginSvc';
    val: number;
    constructor(c2: Context, config: { val: number }) {
      super(c2, 'pluginSvc')
      this.val = config.val
      ;(this as any)[symbols.initHooks] = [() => log.push('initHook')]
    }
    [Service.init]() {
      log.push('init')
      return () => {
        log.push('disposed')
      }
    }
  }

  const pctx = new Context() as any
  const fib = pctx.plugin(PluginSvc, { val: 42 })
  await fib
  const preLog = [...log]
  const valSeen = pctx.pluginSvc?.val
  const stateActive = fib.state
  const instChecks = [
    pctx.pluginSvc instanceof PluginSvc,
    pctx.pluginSvc instanceof Service,
  ]
  await fib.dispose()
  const postLog = [...log]
  const clearedAfterDispose = pctx.get('pluginSvc') === undefined

  trace(c, 2, 'service_plugin_class_init_hooks_and_teardown', {
    pre_log: preLog,
    val_seen: valSeen,
    state_active: stateActive,
    inst_checks: instChecks,
    post_log: postLog,
    cleared_after_dispose: clearedAfterDispose,
  })

  casePass(c)
}

async function runCase2() {
  const c = 'case_2_v02_service_callable_extend_and_filter'

  class CallableSvc extends Service {
    static provide = 'callSvc';
    prefix = 'p';
    [Service.invoke](arg: string) {
      const callerTag = (this as any).ctx?.tag ?? 'none'
      return `${this.name}:${(this as any).prefix}:${callerTag}:${arg}`
    }
  }

  const root = new Context() as any
  root.tag = 'root'
  const child = root.extend({ tag: 'child' })
  const fib = root.plugin(CallableSvc)
  await fib

  const directCall = (root.get('callSvc') as any)('a')
  const callerForwardCall = child.callSvc('b')
  const rootTypeof = typeof root.callSvc
  const callInst = [
    root.callSvc instanceof CallableSvc,
    root.callSvc instanceof Service,
  ]

  trace(c, 1, 'service_callable_invoke_and_tracker_forwarding', {
    direct_call: directCall,
    caller_forward_call: callerForwardCall,
    root_typeof: rootTypeof,
    call_inst: callInst,
  })

  class PlainSvc extends Service {
    static provide = 'plainSvc'
    baseTag = 'base'
    readTag() {
      return (this as any).extTag ?? this.baseTag
    }
  }

  const fctx = new Context() as any
  const plain = new PlainSvc(fctx, 'plainSvc')
  const plainExt = (plain as any)[Service.extend]({ extTag: 'derived' })
  const callableExt = (root.get('callSvc') as any)[Service.extend]({ prefix: 'q' })

  const isoSame = fctx.extend({})
  const isoDiff = fctx.isolate('plainSvc')
  const filterResults = [
    (plain as any)[symbols.filter](isoSame),
    (plain as any)[symbols.filter](isoDiff),
  ]

  trace(c, 2, 'service_extend_and_filter_isolation', {
    plain_base_read: plain.readTag(),
    plain_ext_read: plainExt.readTag(),
    plain_base_after: (plain as any).extTag === undefined,
    callable_ext_typeof: typeof callableExt,
    callable_ext_call: callableExt('c'),
    filter_results: filterResults,
  })

  await fib.dispose()
  casePass(c)
}

async function runCase3() {
  const c = 'case_3_v03_service_resolve_config_and_has_instance'

  class DefaultCfgSvc extends Service<any> {
    static provide = 'cfgSvc'
  }
  class MergeCfgSvc extends Service<any> {
    static provide = 'mergeSvc'
    Config = {
      merge: (...cfgs: any[]) => ({
        count: cfgs.length,
        tags: cfgs.map((x) => x.tag),
      }),
    }
  }

  const r1 = new Context() as any
  const root1 = r1.intercept('cfgSvc', { a: 1, shared: 'root', rOnly: true })
  const mid1 = root1.intercept('cfgSvc', { b: 2, shared: 'mid' })
  const leaf1 = mid1.extend({})
  const sDef = new DefaultCfgSvc(leaf1, 'cfgSvc')
  const resolvedDef = (sDef as any)[Service.resolveConfig](
    { baseOnly: 10, a: 0, shared: 'base' },
    { headOnly: 99, shared: 'head' },
  )
  const resolvedNoHead = (sDef as any)[Service.resolveConfig]({ baseOnly: 10, shared: 'base' })

  const r2 = new Context() as any
  const m2 = r2.intercept('mergeSvc', { tag: 'root' }).intercept('mergeSvc', { tag: 'mid' })
  const sMerge = new MergeCfgSvc(m2, 'mergeSvc')
  const resolvedMerge = (sMerge as any)[Service.resolveConfig]({ tag: 'base' }, { tag: 'head' })

  trace(c, 1, 'service_resolve_config_intercept_chain_and_custom_merge', {
    def_keys_sorted: Object.keys(resolvedDef).sort(),
    def_shared: resolvedDef.shared,
    def_a: resolvedDef.a,
    def_b: resolvedDef.b,
    def_base_only: resolvedDef.baseOnly,
    def_head_only: resolvedDef.headOnly,
    no_head_shared: resolvedNoHead.shared,
    merge_count: resolvedMerge.count,
    merge_tags: resolvedMerge.tags,
  })

  class SubA extends Service {
    static provide = 'subA'
  }
  class SubB extends SubA {
    static provide = 'subB'
  }
  class Unrelated {
    marker = true
  }
  class CallSub extends Service {
    static provide = 'callSub';
    [Service.invoke]() {
      return 'ok'
    }
  }

  const hctx = new Context() as any
  const instA = new SubA(hctx, 'subA')
  const instB = new SubB(hctx, 'subB')
  const instU = new Unrelated()
  const instCall = new CallSub(hctx, 'callSub')
  const tracedB = hctx.subB

  trace(c, 2, 'service_has_instance_proxies_and_falsy', {
    falsy_null: (null as any) instanceof Service,
    falsy_undef: (undefined as any) instanceof Service,
    plain_obj: ({} as any) instanceof Service,
    unrelated: instU instanceof Service,
    a_is_service: instA instanceof Service,
    a_is_sub_a: instA instanceof SubA,
    a_is_sub_b: instA instanceof SubB,
    b_is_service: instB instanceof Service,
    b_is_sub_a: instB instanceof SubA,
    b_is_sub_b: instB instanceof SubB,
    call_is_service: instCall instanceof Service,
    call_is_call_sub: instCall instanceof CallSub,
    traced_b_is_service: tracedB instanceof Service,
    traced_b_is_sub_a: tracedB instanceof SubA,
    traced_b_is_sub_b: tracedB instanceof SubB,
  })

  casePass(c)
}

async function runCase4() {
  const c = 'case_4_v04_package_barrel_and_cross_package_flow'

  const presentChecks = [
    typeof cordis.Context === 'function',
    typeof cordis.isBailed === 'function',
    typeof cordis.EventsService === 'function',
    FiberState.ACTIVE === 2,
    typeof cordis.CordisError === 'function',
    typeof cordis.ValidationError === 'function',
    typeof cordis.resolveConfig === 'function',
    typeof cordis.Fiber === 'function',
    LoggerLevel.INFO === 2,
    typeof cordis.defaultFormatters === 'object',
    typeof cordis.Logger === 'function',
    Array.isArray(cordis.c16),
    Array.isArray(cordis.c256),
    typeof cordis.LoggerService === 'function',
    typeof cordis.Inject === 'function',
    typeof cordis.RegistryService === 'function',
    typeof cordis.Service === 'function',
    typeof cordis.DisposableList === 'function',
    typeof cordis.symbols === 'object',
    typeof cordis.isConstructor === 'function',
    typeof cordis.joinPrototype === 'function',
    typeof cordis.isObject === 'function',
    typeof cordis.getPropertyDescriptor === 'function',
    typeof cordis.getTraceable === 'function',
    typeof cordis.withProps === 'function',
    typeof cordis.createCallable === 'function',
    typeof cordis.composeError === 'function',
    typeof cordis.buildOuterStack === 'function',
  ]
  const excludesReflect = !('ReflectService' in cordis) && !('isSpecialProperty' in cordis)
  const symMatch = [
    Service.init === symbols.init,
    Service.check === symbols.check,
    Service.config === symbols.config,
    Service.invoke === symbols.invoke,
    Service.extend === symbols.extend,
    Service.tracker === symbols.tracker,
    Service.resolveConfig === symbols.resolveConfig,
  ]

  trace(c, 1, 'cordis_barrel_exports_surface_and_excludes_reflect', {
    all_28_present: presentChecks.every(Boolean),
    present_count: presentChecks.filter(Boolean).length,
    excludes_reflect: excludesReflect,
    sym_match: symMatch.every(Boolean),
  })

  class DbSvc extends Service<{ dsn?: string }> {
    static provide = 'db'
    query(sql: string) {
      return `${(this[Service.resolveConfig]({ dsn: 'mem' }) as any).dsn}:${sql}`
    }
  }

  const app = new Context() as any
  const evs: string[] = []
  const msgs: string[] = []
  app.logger.exporter({
    colors: false,
    export(msg: any) {
      if (msg.name === 'app') {
        msgs.push(Logger.format(this, msg))
      }
    },
  })
  app.on('db/query', (sql: string) => evs.push(sql))
  const ic = app.intercept('db', { dsn: 'pg://local' })
  const dbFib = ic.plugin(DbSvc)
  await dbFib
  let queryOut = ''
  const consFib = ic.inject(['db'], (c2: any) => {
    queryOut = c2.db.query('select 1')
    c2.emit('db/query', 'select 1')
    c2.logger('app').info('q=%s', queryOut)
  })
  await consFib
  const activeBoth = dbFib.state === FiberState.ACTIVE && consFib.state === FiberState.ACTIVE
  await app.fiber.dispose()
  await drain()

  trace(c, 2, 'cordis_barrel_end_to_end_app_flow', {
    query_out: queryOut,
    events_len: evs.length,
    msg0: msgs[0],
    active_both: activeBoth,
    db_gone_after_dispose: app.get('db') === undefined,
  })

  casePass(c)
}

async function main() {
  await runCase1()
  await runCase2()
  await runCase3()
  await runCase4()
  console.log('ALL_SPEC_PASS|4')
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
