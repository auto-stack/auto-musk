import { Context } from './rc/vendor/cordis/src/context.ts'
import { EventsService, isBailed } from './rc/vendor/cordis/src/events.ts'
import { Logger, LoggerLevel, LoggerService, c16, c256 } from './rc/vendor/cordis/src/logger.ts'
import { ReflectService } from './rc/vendor/cordis/src/reflect.ts'
import { getTraceable, symbols } from './rc/vendor/cordis/src/utils.ts'

function trace(caseName: string, step: number, op: string, payload: Record<string, unknown>) {
  console.log('TRACE|' + JSON.stringify({ case: caseName, step, op, ...payload }))
}

function casePass(caseName: string) {
  console.log('CASE_PASS|' + caseName)
}

function runCase1() {
  const c = 'case_1_v01_context_brand_extend_isolate_intercept'
  const ctx = new Context()
  const ext1 = ctx.extend({ tag: 'c1' })
  const plainBrand = { [Symbol.for('cordis.is')]: true }

  trace(c, 1, 'context_brand_root_and_disposables', {
    is_ctx: Context.is(ctx),
    is_ext: Context.is(ext1),
    is_plain_brand: Context.is(plainBrand),
    is_null: Context.is(null),
    is_num: Context.is(42),
    same_root: ctx.root === ctx,
    ext_root_same: ext1.root === ctx,
    root_disp_len: ctx.fiber._disposables.length,
    has_on: 'on' in ctx,
    has_emit: 'emit' in ctx,
    has_provide: 'provide' in ctx,
  })

  const useBase = ctx.extend({ role: 'useSite' })
  const shadowWrap = Object.assign(Object.create(useBase), { [symbols.shadow]: ctx })
  const extShadow = shadowWrap.extend({ extra: 9 })
  const unwrapped = getTraceable(extShadow, extShadow)
  const preservedShadow = Reflect.getOwnPropertyDescriptor(extShadow, symbols.shadow)?.value === ctx

  const lbl = Symbol('db')
  const isoA = ctx.isolate('db', lbl)
  const isoB = ctx.isolate('db', lbl)
  const isoFresh = ctx.isolate('db')

  const int1 = ctx.intercept('logger', { level: 3 })
  const int2 = int1.intercept('logger', { name: 'sub' })

  trace(c, 2, 'extend_shadow_isolate_intercept', {
    unwrapped_extra: unwrapped.extra,
    preserved_shadow: preservedShadow,
    iso_join: isoA[Context.isolate].db === isoB[Context.isolate].db,
    iso_fresh_diff: isoA[Context.isolate].db !== isoFresh[Context.isolate].db,
    parent_iso_clean: !('db' in ctx[Context.isolate]),
    parent_int_clean: !('logger' in ctx[Context.intercept]),
    int1_level: int1[Context.intercept].logger.level,
    int2_name: int2[Context.intercept].logger.name,
    int2_proto_level: Object.getPrototypeOf(int2[Context.intercept]).logger.level,
  })

  casePass(c)
}

function runCase2() {
  const c = 'case_2_v02_reflect_provide_accessor_mixin_proxy'
  const ctx = new Context() as any
  ctx._priv = 11
  ctx['0'] = 'zero'
  ctx['-5'] = 'neg'

  const dispDb = ctx.provide('db', { kind: 'pg', ping: () => 'pong' })
  let dupMsg = ''
  try {
    ctx.provide('db', { kind: 'mysql' })
  } catch (e: any) {
    dupMsg = e.message
  }

  let unprovMsg = ''
  try {
    ctx.set('missing', 1)
  } catch (e: any) {
    unprovMsg = e.message
  }

  ctx.set('db', { kind: 'sqlite', ping: () => 'ok' })
  const afterSetKind = ctx.db.kind
  const inBeforeDisp = 'db' in ctx
  dispDb()
  const afterDisp = ctx.reflect.get('db', false) === undefined

  let accStore = 5
  const dispAcc = ctx.accessor('acc', {
    get() { return accStore },
    set(v: number) { accStore = v; return true },
  })
  const accRead1 = ctx.acc
  ctx.acc = 42
  const accRead2 = ctx.acc
  const dispRo = ctx.accessor('roAcc', { get() { return 99 } })
  const roSetOk = Reflect.set(ctx, 'roAcc', 100)
  let conflictMsg = ''
  try {
    ctx.provide('acc', 1)
  } catch (e: any) {
    conflictMsg = e.message
  }
  dispAcc()
  dispRo()

  const dispLz = ctx.provide('01', 'lz')
  const leadingZeroProv = ctx['01'] === 'lz'
  dispLz()

  trace(c, 1, 'special_props_provide_and_accessor', {
    priv_val: ctx._priv,
    zero_val: ctx['0'],
    neg_val: ctx['-5'],
    leading_zero_prov: leadingZeroProv,
    leading_zero_undef: ctx['01'] === undefined,
    plus_one_undef: ctx['+1'] === undefined,
    float_undef: ctx['1.5'] === undefined,
    in_before_disp: inBeforeDisp,
    dup_msg: dupMsg,
    unprov_msg: unprovMsg,
    after_set_kind: afterSetKind,
    after_disp_undef: afterDisp,
    acc_read1: accRead1,
    acc_read2: accRead2,
    ro_set_ok: roSetOk,
    conflict_msg: conflictMsg,
  })

  const dispMath = ctx.provide('mathSvc', {
    val: 10,
    mult(k: number) {
      return this.val * k
    },
  })
  const dispMixArr = ctx.mixin('mathSvc', ['mult'])
  const dispMixMap = ctx.mixin('mathSvc', { val: 'mathVal' })
  const mixMult = ctx.mult(3)
  const mixVal = ctx.mathVal
  const inMix = 'mult' in ctx && 'mathVal' in ctx

  const targetArg: any = {
    x: 7,
    [symbols.tracker]: { property: 'ctx' },
    ctx,
  }
  const boundFn = ctx.reflect.bind((item: any) => item.x + (Context.is(item[symbols.caller]) ? 100 : 0))
  const boundRes = boundFn(targetArg)

  dispMixArr()
  dispMixMap()
  dispMath()

  trace(c, 2, 'mixin_trace_and_bind', {
    mix_mult: mixMult,
    mix_val: mixVal,
    in_mix: inMix,
    in_after_disp: !('mult' in ctx) && !('mathVal' in ctx),
    bound_res: boundRes,
    is_Events: ctx.events instanceof EventsService || typeof ctx.events.emit === 'function',
    is_Reflect: ctx.reflect instanceof ReflectService || typeof ctx.reflect.provide === 'function',
    is_LoggerSvc: typeof ctx.logger === 'function' && typeof ctx.logger.exporter === 'function',
  })

  casePass(c)
}

async function runCase3() {
  const c = 'case_3_v03_events_modes_symbols_filter_and_errors'
  const ctx = new Context() as any

  const bailFlags = [
    isBailed(0),
    isBailed(''),
    isBailed(Number.NaN),
    isBailed(true),
    isBailed(false),
    isBailed(null),
    isBailed(undefined),
  ]

  const dispatched: string[] = []
  const dispDispatch = ctx.on('internal/dispatch', (mode: string, evName: string | symbol) => {
    dispatched.push(mode + ':' + String(evName))
  })
  const symEv = Symbol.for('cordis.test.symEv')
  const dispSym = ctx.on(symEv, (x: number) => x + 1)
  ctx.emit('pub/a', 1)
  const symRes = ctx.bail(symEv, 10)
  ctx.emit('internal/secret', 99)
  dispDispatch()
  dispSym()

  const nullRecvSeen: any[] = []
  const dispPing = ctx.on('ping', function (this: any, v: number) {
    nullRecvSeen.push((this === null ? 'null' : 'other') + ':' + v)
  })
  ctx.bail(null, 'ping', 7)
  dispPing()

  const cA = ctx.extend({ tag: 'A' })
  const cB = ctx.extend({ tag: 'B' })
  const filterSeen: string[] = []
  const dA = cA.on('filt', () => filterSeen.push('A'))
  const dB = cB.on('filt', () => filterSeen.push('B'))
  const dBg = cB.on('filt', () => filterSeen.push('B-global'), { global: true })
  ctx.emit({ [Context.filter]: (t: any) => t.tag === 'A' }, 'filt')
  dA()
  dB()
  dBg()

  const dispBail = [
    ctx.on('bcheck', () => false),
    ctx.on('bcheck', () => null),
    ctx.on('bcheck', () => 0),
    ctx.on('bcheck', () => 99),
  ]
  const bailVal = ctx.bail('bcheck')
  dispBail.forEach((d) => d())

  trace(c, 1, 'is_bailed_resolve_filter_emit_bail', {
    bail_flags: bailFlags,
    dispatched,
    sym_res: symRes,
    null_recv: nullRecvSeen,
    filter_seen: filterSeen,
    bail_val: bailVal,
  })

  const wfOrder: string[] = []
  const dw1 = ctx.on('wf', (_x: number, next: () => any) => {
    wfOrder.push('normal')
    return 'N:' + next()
  })
  const dw2 = ctx.on('wf', (_x: number, next: () => any) => {
    wfOrder.push('prepend')
    return 'P:' + next()
  }, { prepend: true })
  const wfOut = ctx.waterfall('wf', 1, () => 'INNER')
  let dupNextMsg = ''
  const dwDup = ctx.on('wfDup', (next: () => any) => {
    next()
    next()
  })
  try {
    ctx.waterfall('wfDup', () => 'ok')
  } catch (e: any) {
    dupNextMsg = e.message
  }
  dw1()
  dw2()
  dwDup()

  let onceCount = 0
  const dispOnce = ctx.once('onlyOnce', () => {
    onceCount += 1
  })
  ctx.emit('onlyOnce')
  ctx.emit('onlyOnce')
  const onceAfterFire = dispOnce()

  const dOn = ctx.on('unfired', () => {})
  const onFirstDisp = dOn()
  const onSecondDisp = dOn()

  const ds1 = ctx.on('ser', async () => false)
  const ds2 = ctx.on('ser', async (n: number) => 'ser-' + n)
  const ds3 = ctx.on('ser', async () => 'never')
  const serOut = await ctx.serial('ser', 5)
  ds1()
  ds2()
  ds3()

  const dp1 = ctx.on('par', () => { throw new Error('p-sync') })
  const dp2 = ctx.on('par', async () => { throw new Error('p-async') })
  let parAggErrs: string[] = []
  try {
    await ctx.parallel('par')
  } catch (e: any) {
    parAggErrs = (e.errors || []).map((x: any) => x.message)
  }
  dp1()
  dp2()

  trace(c, 2, 'waterfall_serial_parallel_and_once', {
    wf_order: wfOrder,
    wf_out: wfOut,
    dup_next_msg: dupNextMsg,
    once_count: onceCount,
    once_after_undef: onceAfterFire === undefined,
    on_disp_pair: [onFirstDisp === true, onSecondDisp === undefined],
    ser_out: serOut,
    par_agg_errs: parAggErrs,
  })

  casePass(c)
}

function runCase4() {
  const c = 'case_4_v04_logger_format_color_levels_errors_and_buffer'
  const lvls = [LoggerLevel.ERROR, LoggerLevel.WARN, LoggerLevel.INFO, LoggerLevel.DEBUG]
  const codes = [
    Logger.code('cordis', 0),
    Logger.code('cordis', 1),
    Logger.code('cordis', 2),
    Logger.code('app:server', 2),
    Logger.code('very-long-subsystem-name', 2),
  ]

  const expNoCol: any = { colors: false, export: () => {} }
  const expCol1: any = { colors: 1, export: () => {} }
  const expCol3: any = { colors: 3, maxLength: 10, export: () => {} }

  const colNo = Logger.color(expNoCol, 6, 'hi', ';1')
  const col1 = Logger.color(expCol1, 6, 'hi', ';1')
  const col3 = Logger.color(expCol3, 39, 'hi', ';1')

  const fmtPlain = Logger.format(expNoCol, {
    sn: 1, ts: 0, type: 'info', level: 2, name: 'cordis',
    args: ['%s %d %i %f %o %O %c%C %% %z', 'ok', 3.9, -4.7, 1.5, { a: 1 }, [2, 3], 'skip', 'x', 'tail', { b: 2 }],
  })
  const fmtTrunc = Logger.format(expCol3, {
    sn: 2, ts: 0, type: 'info', level: 2, name: 'cordis',
    args: ['hello world again\nsecond line ok'],
  })
  const errObj = new Error('boom-msg')
  errObj.stack = 'Error: boom-msg\n    at test (t:1:1)'
  const fmtErr = Logger.format(expNoCol, {
    sn: 3, ts: 0, type: 'error', level: 0, name: 'cordis',
    args: [errObj],
  })

  trace(c, 1, 'logger_palette_code_color_and_format', {
    levels: lvls,
    c16_info: [c16.length, c16[0], c16[c16.length - 1]],
    c256_info: [c256.length, c256[0], c256[c256.length - 1]],
    codes: codes.map((x) => (x === undefined ? -1 : x)),
    col_no: colNo,
    col_1: col1,
    col_3: col3,
    fmt_plain: fmtPlain,
    fmt_trunc: fmtTrunc,
    fmt_err: fmtErr,
  })

  const ctx = new Context()
  const exported: string[] = []
  const dispExp = ctx.logger.exporter({
    colors: false,
    levels: { default: LoggerLevel.INFO, noisy: LoggerLevel.WARN },
    export(msg) {
      exported.push(msg.sn + ':' + msg.name + ':' + msg.type + ':' + msg.level + ':' + String(msg.args[0]?.message ?? msg.args[0]))
    },
  })

  const noisyLg = ctx.logger('noisy')
  noisyLg.debug('dropped-d')
  noisyLg.info('dropped-i')
  noisyLg.warn('kept-w')
  ctx.logger.info('root-msg')

  const intCtx = ctx.intercept('logger', { level: LoggerLevel.DEBUG }).intercept('logger', { name: 'renamed' })
  intCtx.logger.debug('dbg-after-int')

  const rootCause = new Error('inner-cause')
  const outerErr = new Error('outer-err', { cause: rootCause })
  ctx.logger('err').error(outerErr)

  const aggErr = new AggregateError([new Error('agg-1'), new Error('agg-2')], 'agg-outer')
  ctx.logger('agg').error(aggErr)

  const emptyAgg = new AggregateError([], 'empty-agg')
  ctx.logger('agg').error(emptyAgg)

  const bufSizeDefault = ctx.logger.bufferSize
  dispExp()

  trace(c, 2, 'logger_methods_cause_aggregate_buffer_and_intercept', {
    buf_size_default: bufSizeDefault,
    exported,
  })

  casePass(c)
}

async function main() {
  runCase1()
  runCase2()
  await runCase3()
  runCase4()
  console.log('ALL_SPEC_PASS|4')
}

main()
