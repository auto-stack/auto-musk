import { inspect } from 'node:util'
import { Context, Service } from '@deepseek-ai/cordis'
import Timer from '@deepseek-ai/cordis-plugin-timer'
import NodeConsoleExporter from '@deepseek-ai/cordis-plugin-logger-console'
import SharedConsoleExporter from './rc/vendor/logger-console/src/shared.ts'
import BrowserConsoleExporter from './rc/vendor/logger-console/src/browser.ts'

const rawStdoutLog = console.log.bind(console)

function trace(c: string, step: number, op: string, payload: Record<string, unknown>) {
  rawStdoutLog(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string) {
  rawStdoutLog(`CASE_PASS|${c}`)
}

function flushMicrotasks() {
  return Promise.resolve().then(() => Promise.resolve()).then(() => Promise.resolve())
}

function createFakeTimers(initialMs = 0) {
  let nowMs = initialMs
  let nextId = 1
  const entries: Array<{ id: number; isInterval: boolean; fireAt: number; delay: number; cb: (...a: any[]) => void; args: any[]; cancelled: boolean }> = []

  const orig = {
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
    setInterval: globalThis.setInterval,
    clearInterval: globalThis.clearInterval,
    dateNow: Date.now,
  }

  function sched(isInterval: boolean, cb: (...a: any[]) => void, delay = 0, ...args: any[]) {
    let d = Number(delay) || 0
    if (d < 0) d = 0
    if (isInterval && d <= 0) d = 1
    const id = nextId++
    entries.push({ id, isInterval, fireAt: nowMs + d, delay: d, cb, args, cancelled: false })
    return id as any
  }

  function cancel(id: any) {
    const rec = entries.find(e => e.id === id)
    if (rec) rec.cancelled = true
  }

  globalThis.setTimeout = ((cb: any, delay?: any, ...args: any[]) => sched(false, cb, delay, ...args)) as any
  globalThis.clearTimeout = ((id: any) => cancel(id)) as any
  globalThis.setInterval = ((cb: any, delay?: any, ...args: any[]) => sched(true, cb, delay, ...args)) as any
  globalThis.clearInterval = ((id: any) => cancel(id)) as any
  Date.now = () => nowMs

  return {
    now: () => nowMs,
    setClock: (ms: number) => { nowMs = ms },
    activeCount: () => entries.filter(e => !e.cancelled).length,
    async advance(deltaMs: number) {
      const target = nowMs + Math.max(0, deltaMs)
      while (true) {
        let best: typeof entries[0] | null = null
        for (const e of entries) {
          if (e.cancelled || e.fireAt > target) continue
          if (!best || e.fireAt < best.fireAt || (e.fireAt === best.fireAt && e.id < best.id)) {
            best = e
          }
        }
        if (!best) break
        nowMs = best.fireAt
        if (best.isInterval) {
          best.fireAt = best.fireAt + (best.delay > 0 ? best.delay : 1)
        } else {
          best.cancelled = true
        }
        best.cb(...best.args)
        await flushMicrotasks()
      }
      nowMs = target
      await flushMicrotasks()
    },
    restore() {
      globalThis.setTimeout = orig.setTimeout
      globalThis.clearTimeout = orig.clearTimeout
      globalThis.setInterval = orig.setInterval
      globalThis.clearInterval = orig.clearInterval
      Date.now = orig.dateNow
    },
  }
}

async function runCase1() {
  const c = 'case_1_v01_timer_mixin_and_timeout_modes'
  const ft = createFakeTimers(1000)
  try {
    const ctx = new Context() as any
    await ctx.plugin(Timer)
    const tracker = ctx.timer?.[Service.tracker]

    let cb1Count = 0
    ctx.timeout(() => { cb1Count += 1 }, 20)
    await ft.advance(10)
    const cb1Before = cb1Count
    await ft.advance(10)
    const cb1After20 = cb1Count
    await ft.advance(20)

    let cb2Count = 0
    const d2 = ctx.timeout(() => { cb2Count += 1 }, 20)
    await ft.advance(10)
    d2()
    await ft.advance(20)

    let aliasCount = 0
    ctx.setTimeout(() => { aliasCount += 1 }, 15)
    await ft.advance(15)

    let childCount = 0
    let rootCount = 0
    let child: any = null
    await ctx.plugin(Object.assign((sub: any) => { child = sub }, { inject: ['timer'] }))
    child.timeout(() => { childCount += 1 }, 30)
    ctx.timeout(() => { rootCount += 1 }, 30)
    await ft.advance(10)
    await child.fiber.dispose()
    await ft.advance(25)

    trace(c, 1, 'timer_setup_mixin_and_timeout_callback', {
      has_timer_service: Boolean(ctx.timer),
      tracker_associate: tracker?.associate ?? '',
      tracker_prop: tracker?.property ?? '',
      cb1_before_20: cb1Before,
      cb1_after_20: cb1After20,
      cb1_after_40: cb1Count,
      cb2_cancelled: cb2Count,
      alias_set_timeout: aliasCount,
      child_after_dispose: childCount,
      root_still_fired: rootCount,
      active_after_step1: ft.activeCount(),
    })

    let okResolved = false
    const pOk = ctx.timeout(25).then(() => { okResolved = true })
    await ft.advance(10)
    const okBefore = okResolved
    await ft.advance(15)
    await pOk

    let c2: any = null
    await ctx.plugin(Object.assign((sub: any) => { c2 = sub }, { inject: ['timer'] }))
    let dispErr = ''
    const pDisp = c2.timeout(50).catch((e: any) => { dispErr = e?.message ?? String(e) })
    await ft.advance(10)
    await c2.fiber.dispose()
    await pDisp

    await ctx.fiber.dispose()
    trace(c, 2, 'timeout_promise_and_dispose_rejection', {
      ok_before: okBefore,
      ok_after: okResolved,
      dispose_err: dispErr,
      active_after_dispose: ft.activeCount(),
    })
    casePass(c)
  } finally {
    ft.restore()
  }
}

async function runCase2() {
  const c = 'case_2_v02_interval_async_iter_throttle_debounce'
  const ft = createFakeTimers(2000)
  try {
    const ctx = new Context() as any
    await ctx.plugin(Timer)

    let intvCount = 0
    const dispIntv = ctx.setInterval(() => { intvCount += 1 }, 10)
    await ft.advance(35)
    const ticksAt35 = intvCount
    dispIntv()
    await ft.advance(30)
    const ticksAfterCancel = intvCount

    const iter1 = ctx.interval(10)
    const selfMatch = iter1[Symbol.asyncIterator]() === iter1
    const order: number[] = []
    const r0 = iter1.next().then((v: any) => { order.push(0); return v })
    const r1 = iter1.next().then((v: any) => { order.push(1); return v })
    const r2 = iter1.next().then((v: any) => { order.push(2); return v })
    await ft.advance(10)
    const ord1 = [...order]
    await ft.advance(20)
    const vals = await Promise.all([r0, r1, r2])
    const ret1 = await iter1.return!('fin')
    const afterRet = await iter1.next()

    const iter2 = ctx.interval(10)
    let rej1 = ''
    let rej2 = ''
    const p2a = iter2.next().catch((e: any) => { rej1 = e?.message ?? String(e) })
    const p2b = iter2.next().catch((e: any) => { rej2 = e?.message ?? String(e) })
    const thrRes = await iter2.throw!(new Error('boom'))
    await Promise.all([p2a, p2b])
    let afterThrowErr = ''
    await iter2.next().catch((e: any) => { afterThrowErr = e?.message ?? String(e) })

    let c3: any = null
    await ctx.plugin(Object.assign((sub: any) => { c3 = sub }, { inject: ['timer'] }))
    const iter3 = c3.interval(10)
    let dispRej = ''
    const p3 = iter3.next().catch((e: any) => { dispRej = e?.message ?? String(e) })
    await c3.fiber.dispose()
    await p3

    trace(c, 1, 'interval_cb_and_async_iterator_ordering', {
      ticks_at_35: ticksAt35,
      ticks_after_cancel: ticksAfterCancel,
      iter_self_match: selfMatch,
      ord_after_10: ord1,
      ord_final: order,
      tick_vals_done: vals.every((v: any) => v.done === false),
      ret_val: ret1,
      after_ret_val: afterRet,
      throw_resolved_done: Boolean(thrRes.done && thrRes.value === undefined),
      throw_pending_errs: [rej1, rej2],
      after_throw_err: afterThrowErr,
      dispose_iter_err: dispRej,
      active_after_iter: ft.activeCount(),
    })

    const thrCalls: string[] = []
    const thr = ctx.throttle((v: string) => { thrCalls.push(v) }, 10, false)
    thr('a')
    thr('b')
    const thrImmediate = [...thrCalls]
    await ft.advance(10)
    const thrTrailing = [...thrCalls]
    thr('c')
    thr.dispose()
    thr('d')
    await ft.advance(20)

    const ntCalls: string[] = []
    const thrNt = ctx.throttle((v: string) => { ntCalls.push(v) }, 10, true)
    thrNt('x')
    thrNt('y')
    await ft.advance(20)

    const debCalls: string[] = []
    const deb = ctx.debounce((v: string) => { debCalls.push(v) }, 10)
    deb('one')
    deb('two')
    await ft.advance(5)
    const debMid = [...debCalls]
    await ft.advance(10)
    const debAfter = [...debCalls]
    deb('stale')
    await ctx.fiber.dispose()
    deb('after_dispose')
    await ft.advance(20)

    trace(c, 2, 'throttle_debounce_and_disposal', {
      thr_immediate: thrImmediate,
      thr_trailing: thrTrailing,
      thr_after_dispose: thrCalls,
      thr_no_trailing: ntCalls,
      deb_mid: debMid,
      deb_after: debAfter,
      deb_final: debCalls,
      active_final: ft.activeCount(),
    })
    casePass(c)
  } finally {
    ft.restore()
  }
}

async function runCase3() {
  const c = 'case_3_v03_logger_console_shared_and_node'
  const origLog = console.log
  const origDateNow = Date.now
  const captured: any[] = []
  try {
    Date.now = () => 1000
    const ctx = new Context() as any

    const leftOut = await (async () => {
      const s = new SharedConsoleExporter(ctx, {
        colors: false,
        showTime: '--- ',
        showDiff: true,
        label: { width: 6, margin: 1, align: 'left' },
      })
      const rendered = s.render({
        id: 1,
        name: 'app',
        type: 'info',
        ts: 1250,
        meta: {},
        args: ['line1\nline2', 7],
      } as any)
      await ctx.fiber.dispose()
      return rendered
    })()

    const ctxR = new Context() as any
    Date.now = () => 1000
    const sRight = new SharedConsoleExporter(ctxR, {
      colors: 2,
      showTime: '',
      showDiff: true,
      label: { width: 6, margin: 2, align: 'right' },
    })
    const rightOut = sRight.render({
      id: 2,
      name: 'ui',
      type: 'warn',
      ts: 1500,
      meta: {},
      args: ['warned'],
    } as any)
    await ctxR.fiber.dispose()

    trace(c, 1, 'shared_config_render_align_diff_multiline', {
      exporter_name: SharedConsoleExporter.name,
      has_config_schema: Boolean(SharedConsoleExporter.Config),
      left_rendered: leftOut,
      right_rendered: rightOut,
    })

    const ctxN = new Context() as any
    Date.now = () => 1000
    console.log = (...args: any[]) => { captured.push(args) }
    await ctxN.plugin(NodeConsoleExporter, { colors: 0, showTime: '', showDiff: false })
    ctxN.logger('node').info('obj=%o arr=%O', { a: 1, b: 'hi' }, [1, true, null])
    const loggedCount = captured.length
    const firstLog = String(captured[0]?.[0] ?? '')
    const fmtPlain = inspect({ k: 'v', n: 3 }, { colors: false, depth: Infinity, compact: true, breakLength: Infinity })
    const fmtColored = inspect({ k: 'v' }, { colors: true, depth: Infinity, compact: true, breakLength: Infinity })
    await ctxN.fiber.dispose()
    ctxN.logger('node').info('after_dispose')
    const countAfterDispose = captured.length

    trace(c, 2, 'node_exporter_inspect_and_console_sink', {
      logged_count: loggedCount,
      first_log: firstLog,
      fmt_plain: fmtPlain,
      fmt_colored: fmtColored,
      count_after_dispose: countAfterDispose,
    })
    casePass(c)
  } finally {
    console.log = origLog
    Date.now = origDateNow
  }
}

async function runCase4() {
  const c = 'case_4_v04_logger_console_browser_and_lifecycle'
  const origLog = console.log
  const origWarn = console.warn
  const origError = console.error
  const calls: Array<{ method: string; args: any[] }> = []
  try {
    console.log = (...args: any[]) => { calls.push({ method: 'log', args }) }
    console.warn = (...args: any[]) => { calls.push({ method: 'warn', args }) }
    console.error = (...args: any[]) => { calls.push({ method: 'error', args }) }

    const ctx = new Context() as any
    await ctx.plugin(BrowserConsoleExporter, { showTime: '', showDiff: false })
    const ic = ctx.intercept('logger', { level: 3 })
    const lg = ic.logger('ui')
    lg.error('boom', 1)
    lg.warn('caution', { x: 2 })
    lg.info('ready', true)
    lg.debug('trace', 'd')

    const step1Calls = calls.map(item => [item.method, ...item.args])
    trace(c, 1, 'browser_exporter_method_routing_and_args', {
      call_count: calls.length,
      calls: step1Calls,
    })

    const bexp = new BrowserConsoleExporter(ctx.extend(), { colors: false, showTime: '', showDiff: false })
    const inheritedRender = bexp.render({
      id: 9,
      name: 'ui',
      type: 'info',
      ts: 100,
      meta: {},
      args: ['ok'],
    } as any)
    const countBeforeDispose = calls.length
    await ctx.fiber.dispose()
    ctx.logger('ui').info('ignored_after_dispose')

    trace(c, 2, 'browser_exporter_dispose_and_multi_exporter_parity', {
      inherited_render: inheritedRender,
      added_after_dispose: calls.length - countBeforeDispose,
    })
    casePass(c)
  } finally {
    console.log = origLog
    console.warn = origWarn
    console.error = origError
  }
}

async function main() {
  await runCase1()
  await runCase2()
  await runCase3()
  await runCase4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
