import { defineProperty } from '@deepseek-ai/cosmokit'
import { Context } from './rc/vendor/cordis/src/context.ts'
import {
  FiberState,
  CordisError,
  ValidationError,
  resolveConfig,
} from './rc/vendor/cordis/src/fiber.ts'
import {
  Inject,
  RegistryService,
} from './rc/vendor/cordis/src/registry.ts'
import { symbols } from './rc/vendor/cordis/src/utils.ts'

function trace(c: string, step: number, op: string, payload: Record<string, any>) {
  console.log('TRACE|' + JSON.stringify({ case: c, step, op, ...payload }))
}

function casePass(c: string) {
  console.log('CASE_PASS|' + c)
}

function barrier() {
  return Promise.withResolvers<undefined>()
}

async function runCase1() {
  const c = 'case_1_v01_registry_inject_validation_and_effects'
  const ctx = new Context() as any
  const reg: RegistryService = ctx.registry

  function namedFn(_c: Context) {}
  function apply() {}
  const objPlugin = { apply(_c: Context) {} }

  const resFn = reg.resolve(namedFn) === namedFn
  const resObj = reg.resolve(objPlugin) === objPlugin.apply
  const resBad = reg.resolve(123 as any) === undefined

  const fApply = ctx.plugin(apply)
  const applyName = fApply.name
  const fNamed = ctx.plugin({ name: 'alpha', apply() {} })
  const namedName = fNamed.name
  await fApply
  await fNamed

  const c1 = reg.counter
  const c2 = reg.counter
  const hasBefore = reg.has(namedFn)
  ctx.plugin(namedFn)
  const hasMid = reg.has(namedFn)
  const sizeMid = reg.size
  reg.delete(namedFn)
  const hasAfter = reg.has(namedFn)

  const injArr = Inject.resolve(['db', 'cache'])
  const protoParent: any = { parentSvc: true }
  const protoSub: any = Object.create(protoParent)
  defineProperty(protoSub, symbols.checkProto, true)
  protoSub.childSvc = { a: 1 }
  const injProto = Inject.resolve(protoSub)

  let decBadMsg = ''
  try {
    Inject('x' as any)(() => {}, { kind: 'field' } as any)
  } catch (e: any) {
    decBadMsg = e.message
  }

  await fApply.dispose()
  await fNamed.dispose()

  trace(c, 1, 'registry_and_inject_resolve', {
    res_fn: resFn,
    res_obj: resObj,
    res_bad: resBad,
    apply_name: applyName,
    named_name: namedName,
    counter_step: c2 === c1 + 1,
    has_pair: [hasBefore, hasMid, hasAfter],
    size_mid_gt_zero: sizeMid > 0,
    inj_arr_keys: Object.keys(injArr),
    inj_proto_parent: injProto.parentSvc,
    inj_proto_child_a: injProto.childSvc.a,
    dec_bad_msg: decBadMsg,
  })

  const okRuntime: any = {
    Config: { '~standard': { validate: (v: any) => ({ value: { n: v.n } }) } },
  }
  const valOk = resolveConfig(okRuntime, { n: 7 }).n

  const badRuntime: any = {
    Config: { '~standard': { validate: () => ({ issues: [{ message: 'bad', path: ['sub', 'k'] }] }) } },
  }
  let valErrName = ''
  let valErrMsg = ''
  try {
    resolveConfig(badRuntime, {})
  } catch (e: any) {
    valErrName = e.name
    valErrMsg = e.message
  }

  const asyncRuntime: any = {
    Config: { '~standard': { validate: () => Promise.resolve({ value: 1 }) } },
  }
  let asyncCfgMsg = ''
  try {
    resolveConfig(asyncRuntime, {})
  } catch (e: any) {
    asyncCfgMsg = e.message
  }

  const subFib = ctx.plugin(() => {})
  await subFib
  await subFib.dispose()
  let inactiveCode = ''
  try {
    subFib.ctx.effect(() => {})
  } catch (e: any) {
    inactiveCode = e.code
  }

  let invalidEffMsg = ''
  try {
    ctx.effect(() => 123 as any)
  } catch (e: any) {
    invalidEffMsg = e.message
  }

  const effDisp = ctx.effect(() => {
    ctx.effect(() => {}, 'innerEff')
  }, 'outerEff')
  const metas = ctx.fiber.getEffects()
  const metaLabels = metas.map((m: any) => m.label + ':' + m.children.map((x: any) => x.label).join(','))
  effDisp()

  const iterLog: string[] = []
  const iterDisp = ctx.effect(() => [
    () => { iterLog.push('a') },
    () => { iterLog.push('b') },
  ])
  const d1 = iterDisp()
  const d2 = iterDisp()

  trace(c, 2, 'validation_error_resolve_config_and_effect_meta', {
    val_ok: valOk,
    val_err_name: valErrName,
    val_err_msg: valErrMsg,
    async_cfg_msg: asyncCfgMsg,
    inactive_code: inactiveCode,
    invalid_eff_msg: invalidEffMsg,
    meta_labels: metaLabels,
    iter_log: iterLog,
    disp_pair: [d1 === undefined, d2 === undefined],
  })

  casePass(c)
}

async function runCase2() {
  const c = 'case_2_v02_coalesced_updates_and_superseded_failure'

  const runCoalesce = async (inject: boolean) => {
    const ctx = new Context() as any
    ctx.provide('rc11Dependency', 1)
    const started = barrier()
    const release = barrier()
    const applied: number[] = []
    const disposed: number[] = []
    const fiber = await ctx.plugin({
      inject: inject ? ['rc11Dependency'] : [],
      async apply(owner: any, config: { value: number }) {
        applied.push(config.value)
        if (config.value === 1) {
          started.resolve(undefined)
          await release.promise
        }
        owner.effect(() => () => {
          disposed.push(config.value)
        })
      },
    }, { value: 0 })
    const first = fiber.update({ value: 1 })
    await started.promise
    const second = fiber.update({ value: 2 })
    const third = fiber.update({ value: 3 })
    release.resolve(undefined)
    await Promise.all([first, second, third])
    const midState = fiber.state
    const midEff = fiber.effectiveConfig.value
    const midDisposed = [...disposed]
    await fiber.dispose()
    return {
      applied: [...applied],
      midDisposed,
      midState,
      midEff,
      finalDisposed: [...disposed],
    }
  }

  const rNo = await runCoalesce(false)
  const rYes = await runCoalesce(true)

  trace(c, 1, 'coalesce_updates_without_and_with_inject', {
    no_inj_applied: rNo.applied,
    no_inj_mid_disp: rNo.midDisposed,
    no_inj_state: rNo.midState,
    no_inj_eff: rNo.midEff,
    no_inj_final_disp: rNo.finalDisposed,
    inj_applied: rYes.applied,
    inj_mid_disp: rYes.midDisposed,
    inj_state: rYes.midState,
    inj_eff: rYes.midEff,
    inj_final_disp: rYes.finalDisposed,
  })

  const ctx = new Context() as any
  const started = barrier()
  const release = barrier()
  let cleanupCount = 0
  const fiber = ctx.plugin(async (owner: any, config: number) => {
    owner.effect(() => () => {
      cleanupCount += 1
    })
    if (config !== 1) return
    started.resolve(undefined)
    await release.promise
    throw new Error('superseded activation')
  }, 1)
  await started.promise
  const updating = fiber.update(2)
  release.resolve(undefined)
  await updating
  const finState = fiber.state
  const finEff = fiber.effectiveConfig
  await fiber.dispose()

  trace(c, 2, 'superseded_activation_failure_recovery', {
    cleanup_count: cleanupCount,
    state: finState,
    effective_config: finEff,
  })

  casePass(c)
}

async function runCase3() {
  const c = 'case_3_v03_isolated_provider_teardown_and_own_provisions'

  const runTeardown = async (action: 'dispose' | 'restart') => {
    const ctx = new Context() as any
    const realm = ctx.isolate('rc11Service')
    const disposing = barrier()
    const release = barrier()
    const events: string[] = []
    let aliveOk = false
    const provider = await ctx.plugin((owner: any) => {
      const service = { alive: true }
      owner.isolate('rc11Service', realm[Context.isolate].rc11Service).provide('rc11Service', service)
      owner.effect(() => () => {
        events.push('provider')
        service.alive = false
      })
    })
    const consumer = await realm.inject(['rc11Service'], (owner: any) => {
      return async () => {
        disposing.resolve(undefined)
        await release.promise
        aliveOk = owner.rc11Service.alive === true
        events.push('consumer')
      }
    })
    const task = provider[action]()
    await disposing.promise
    const beforeRel = [...events]
    release.resolve(undefined)
    await task
    await consumer.await()
    const afterRel = [...events]
    await provider.dispose()
    return { beforeRel, afterRel, aliveOk }
  }

  const dRes = await runTeardown('dispose')
  const rRes = await runTeardown('restart')

  trace(c, 1, 'retain_isolated_provider_dispose_and_restart', {
    dispose_before: dRes.beforeRel,
    dispose_after: dRes.afterRel,
    dispose_alive_ok: dRes.aliveOk,
    restart_before: rRes.beforeRel,
    restart_after: rRes.afterRel,
    restart_alive_ok: rRes.aliveOk,
  })

  const ctx = new Context() as any
  ctx.provide('rc11View', 'outer')
  let ownerView = ''
  let isoInner = ''
  let childInner = ''
  let ownerAfter = ''
  let isoAfter = ''
  await ctx.inject(['rc11View'], async (owner: any) => {
    const isolated = owner.isolate('rc11View')
    const withdraw = isolated.reflect.provide('rc11View', 'inner')
    ownerView = owner.rc11View
    isoInner = isolated.rc11View
    await isolated.plugin((child: any) => {
      childInner = child.rc11View
    })
    await withdraw()
    ownerAfter = owner.rc11View
    isoAfter = isolated.rc11View
  })

  let uninjectedErr = ''
  await ctx.plugin((owner: any) => {
    owner.isolate('rc11Private').provide('rc11Private', true)
    try {
      void owner.rc11Private
    } catch (e: any) {
      uninjectedErr = e.message
    }
  })

  trace(c, 2, 'own_isolated_provisions_vs_committed_and_uninjected', {
    owner_view: ownerView,
    isolated_inner: isoInner,
    child_inner: childInner,
    owner_after_withdraw: ownerAfter,
    isolated_after_withdraw: isoAfter,
    uninjected_isolated_err: uninjectedErr,
  })

  casePass(c)
}

async function runCase4() {
  const c = 'case_4_v04_retained_updates_race_guards_and_config_identity'

  const ctx1 = new Context() as any
  const old = barrier()
  const failed = Promise.withResolvers<undefined>()
  const values: number[] = []
  const fib1 = await ctx1.plugin((owner: any, config: number) => {
    values.push(config)
    owner.on('internal/update', (cfg: number) => {
      if (cfg === 1) return old.promise
      if (cfg === 3) return failed.promise
    })
  }, 0)
  const first = fib1.update(1)
  const effBefore = fib1.effectiveConfig
  await fib1.update(2)
  const effAfterSecond = fib1.effectiveConfig
  old.resolve(undefined)
  await first
  const effAfterOld = fib1.effectiveConfig
  const third = fib1.update(3)
  let rejMsg = ''
  const checkRej = third.then(() => {}, (e: any) => {
    rejMsg = e.message
  })
  failed.reject(new Error('update rejected'))
  await checkRej
  const rawAfterRej = fib1.rawConfig
  const effAfterRej = fib1.effectiveConfig
  await fib1.dispose()

  trace(c, 1, 'retained_updates_stale_and_rejected', {
    values,
    eff_before_second: effBefore,
    eff_after_second: effAfterSecond,
    eff_after_old_resolve: effAfterOld,
    rej_msg: rejMsg,
    raw_after_rej: rawAfterRej,
    eff_after_rej: effAfterRej,
  })

  const runStale = async (action: 'raw retention' | 'restart' | 'dispose') => {
    const ctx = new Context() as any
    const release = barrier()
    const configs: any[] = []
    const fiber = await ctx.plugin((owner: any, config: any) => {
      configs.push(config)
      owner.on('internal/update', () => release.promise)
    }, { value: 0 })
    const oldUpd = fiber.update({ value: 1 })
    if (action === 'raw retention') fiber.rawConfig = { value: 2 }
    if (action === 'restart') await fiber.restart()
    if (action === 'dispose') await fiber.dispose()
    release.resolve(undefined)
    await oldUpd
    const match = fiber.effectiveConfig === configs[configs.length - 1]
    await fiber.dispose()
    return match
  }

  const staleRawMatch = await runStale('raw retention')
  const staleRestartMatch = await runStale('restart')
  const staleDisposeMatch = await runStale('dispose')

  const ctxId = new Context() as any
  const applied: any[] = []
  const fibId = await ctxId.plugin((owner: any, config: any) => {
    applied.push(config)
    owner.on('internal/update', (_cfg: any, next: () => any) => next())
  }, {})
  fibId.ctx.on('internal/config', (_fiber: any, next: () => object) => ({ ...next() }))
  await fibId.update({ value: 1 })
  const identityMatch = fibId.effectiveConfig === applied[applied.length - 1]
  await fibId.dispose()

  const ctxSym = new Context() as any
  const evName = Symbol('rc11-event')
  let symEvVal = 0
  ctxSym.on(evName, (x: number) => {
    symEvVal = x
  })
  ctxSym.emit(evName, 1)
  const wfName = Symbol('rc11-waterfall')
  ctxSym.on(wfName, (next: () => number) => {
    next()
    return next()
  })
  let dupWfMsg = ''
  try {
    ctxSym.waterfall(wfName, () => 1)
  } catch (e: any) {
    dupWfMsg = e.message
  }

  trace(c, 2, 'stale_after_raw_restart_dispose_identity_and_symbol_waterfall', {
    stale_raw_match: staleRawMatch,
    stale_restart_match: staleRestartMatch,
    stale_dispose_match: staleDisposeMatch,
    identity_match: identityMatch,
    sym_ev_val: symEvVal,
    dup_wf_msg: dupWfMsg,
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

main()
