import assert from 'node:assert/strict'
import { Context, LoggerLevel } from '@deepseek-ai/cordis'
import { bytesToBase64, randomUUID } from '@deepseek-ai/dsh-util-crypto'
import {
  clampTimeout,
  deadline,
  idleWatchdog,
  MAX_TIMER_DELAY_MS,
  timeoutOf,
  TimeoutReason,
} from '@deepseek-ai/dsh-timeout'
import {
  AnonymousEntries,
  bindScopeParent,
  carrierKeyOf,
  createScope,
  isScopeCarrier,
  NamedEntries,
  scopeChainOf,
  ScopedLayers,
  scopeOf,
  scopeParentOf,
  scopeTarget,
  type ScopeKey,
  type ScopeLayer,
} from '@deepseek-ai/dsh-scope'
import DeepSeekLlmApiExtensionRegistry, {
  type DeepSeekLlmApiExtensionRequest,
} from '@deepseek-ai/dsh-deepseek-llm-api-extensions'

declare module '@deepseek-ai/dsh-deepseek-llm-api-extensions/types' {
  interface DeepSeekLlmApiExtensionMap {
    test_alpha: { readonly value: string }
    test_beta: readonly number[]
  }
}

const rawStdoutLog = console.log.bind(console)

function trace(c: string, step: number, op: string, payload: Record<string, unknown>): void {
  rawStdoutLog(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string): void {
  rawStdoutLog(`CASE_PASS|${c}`)
}

function flushMicrotasks(): Promise<void> {
  return Promise.resolve()
    .then(() => Promise.resolve())
    .then(() => Promise.resolve())
    .then(() => Promise.resolve())
}

function createFakeTimers() {
  let nowMs = 0
  let nextId = 1
  const entries: Array<{ id: number; fireAt: number; cb: (...a: any[]) => void; args: any[]; cancelled: boolean }> = []
  const origSetTimeout = globalThis.setTimeout
  const origClearTimeout = globalThis.clearTimeout

  globalThis.setTimeout = ((cb: any, delay = 0, ...args: any[]) => {
    const d = Math.max(0, Number(delay) || 0)
    const id = nextId++
    entries.push({ id, fireAt: nowMs + d, cb, args, cancelled: false })
    return id as any
  }) as any
  globalThis.clearTimeout = ((id: any) => {
    const rec = entries.find(e => e.id === id)
    if (rec) rec.cancelled = true
  }) as any

  return {
    async advance(ms: number) {
      const target = nowMs + Math.max(0, ms)
      while (true) {
        let best: typeof entries[0] | null = null
        for (const e of entries) {
          if (e.cancelled || e.fireAt > target) continue
          if (!best || e.fireAt < best.fireAt || (e.fireAt === best.fireAt && e.id < best.id)) best = e
        }
        if (!best) break
        nowMs = best.fireAt
        best.cancelled = true
        best.cb(...best.args)
        await flushMicrotasks()
      }
      nowMs = target
      await flushMicrotasks()
    },
    activeCount: () => entries.filter(e => !e.cancelled).length,
    restore() {
      globalThis.setTimeout = origSetTimeout
      globalThis.clearTimeout = origClearTimeout
    },
  }
}

function runCase1(): void {
  const c = 'case_1_v01_crypto_uuid_and_base64'
  const v4Re = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
  const minted = Array.from({ length: 64 }, () => randomUUID())
  const v4Valid = minted.filter(id => v4Re.test(id)).length
  const distinctCount = new Set(minted).size

  const origCrypto = globalThis.crypto
  const bare = {
    getRandomValues<T extends ArrayBufferView>(arr: T): T {
      const u8 = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength)
      for (let i = 0; i < u8.length; i += 1) u8[i] = i
      return arr
    },
  }
  Object.defineProperty(globalThis, 'crypto', { value: bare, configurable: true })
  let customUuid = ''
  try {
    customUuid = randomUUID()
  } finally {
    Object.defineProperty(globalThis, 'crypto', { value: origCrypto, configurable: true })
  }

  trace(c, 1, 'random_uuid', {
    v4_valid_count: v4Valid,
    distinct_count: distinctCount,
    custom_uuid: customUuid,
  })

  const emptyB64 = bytesToBase64(new Uint8Array())
  const binB64 = bytesToBase64(new Uint8Array([0, 127, 128, 255]))
  const bigB64 = bytesToBase64(new Uint8Array(0x8001).fill(65))
  const allQufb = bigB64 === 'QUFB'.repeat(10923)

  trace(c, 2, 'bytes_to_base64', {
    empty_b64: emptyB64,
    bin_b64: binB64,
    big_len: bigB64.length,
    big_head: bigB64.slice(0, 12),
    big_tail: bigB64.slice(bigB64.length - 12),
    big_all_qufb: allQufb,
  })

  casePass(c)
}

async function runCase2(): Promise<void> {
  const c = 'case_2_v02_timeout_clamp_deadline_and_watchdog'
  const reason = new TimeoutReason('BASH_TIMEOUT', 100)
  let nanMsg = ''
  try { clampTimeout(Number.NaN, 100, 200, 'bash-local: request.timeoutMs') } catch (e) { nanMsg = (e as Error).message }
  let negErr = false
  try { clampTimeout(-1, 100, 200) } catch { negErr = true }
  let overMaxErr = false
  try { deadline(undefined, MAX_TIMER_DELAY_MS + 1, 'BASH_TIMEOUT') } catch { overMaxErr = true }

  const up0 = new AbortController()
  const dZero = deadline(up0.signal, 0, 'NO_TIMEOUT')
  const zeroBefore = dZero.signal.aborted
  up0.abort(new Error('up'))
  const zeroAfter = dZero.signal.aborted && timeoutOf(dZero.signal) === undefined
  dZero[Symbol.dispose]()

  const dNeg = deadline(undefined, -5, 'NO_TIMEOUT')
  const negNotAborted = !dNeg.signal.aborted
  dNeg[Symbol.dispose]()

  const outerReason = new TimeoutReason('OUTER', 500)
  const fakeCarrier = { reason: outerReason }

  trace(c, 1, 'clamp_and_deadline_sync', {
    max_delay: MAX_TIMER_DELAY_MS,
    reason_name: reason.name,
    reason_code: reason.code,
    reason_ms: reason.timeoutMs,
    reason_msg: reason.message,
    clamp_def: clampTimeout(undefined, 120_000, 600_000),
    clamp_cap: clampTimeout(999_999, 120_000, 600_000),
    clamp_hint: clampTimeout(5_000, 120_000, 600_000),
    clamp_def_cap: clampTimeout(undefined, 900_000, 600_000),
    nan_msg: nanMsg,
    neg_err: negErr,
    over_max_err: overMaxErr,
    zero_before: zeroBefore,
    zero_after: zeroAfter,
    neg_not_aborted: negNotAborted,
    nested_inner_undef: timeoutOf(fakeCarrier, 'INNER') === undefined,
    nested_outer_code: timeoutOf(fakeCarrier, 'OUTER')?.code,
  })

  const ft = createFakeTimers()
  try {
    const up1 = new AbortController()
    const dCancel = deadline(up1.signal, 60_000, 'BASH_TIMEOUT')
    up1.abort(new Error('user cancel'))
    const cancelAborted = dCancel.signal.aborted
    const cancelIsTimeout = timeoutOf(dCancel.signal) !== undefined
    dCancel[Symbol.dispose]()

    const dDisp = deadline(undefined, 100, 'BASH_TIMEOUT')
    dDisp[Symbol.dispose]()
    const dExp = deadline(undefined, 100, 'BASH_TIMEOUT')
    await ft.advance(50)
    const midExpAborted = dExp.signal.aborted
    await ft.advance(50)
    const dispAfterExp = !dDisp.signal.aborted
    const expReason = timeoutOf(dExp.signal)
    dExp[Symbol.dispose]()

    // idleWatchdog: pulse resets deadline; concurrent guard; hang rejects
    const wd1 = idleWatchdog(undefined, 100, 'IDLE')
    let pulseResolved = false
    const slowIter = {
      next: () => new Promise<IteratorResult<string>>((resolve) => {
        setTimeout(() => {
          pulseResolved = true
          resolve({ done: false, value: 'chunk-1' })
        }, 140)
      }),
    }
    const p1 = wd1.next(slowIter)
    let concurrentErr = ''
    try {
      await wd1.next(slowIter)
    } catch (e) {
      concurrentErr = (e as Error).message
    }
    await ft.advance(80)
    wd1.pulse()
    await ft.advance(80)
    const r1 = await p1
    wd1[Symbol.dispose]()
    let disposedErr = ''
    try {
      await wd1.next(slowIter)
    } catch (e) {
      disposedErr = (e as Error).message
    }

    const wd2 = idleWatchdog(undefined, 100, 'IDLE')
    const hangIter = { next: () => new Promise<IteratorResult<number>>(() => {}) }
    const pHang = wd2.next(hangIter)
    let hangErrCode = ''
    const caughtHang = pHang.catch((e) => {
      hangErrCode = e instanceof TimeoutReason ? e.code : 'other'
    })
    await ft.advance(100)
    await caughtHang
    const activeAfterHang = ft.activeCount()
    wd2[Symbol.dispose]()

    trace(c, 2, 'deadline_and_idle_watchdog_async', {
      cancel_aborted: cancelAborted,
      cancel_is_timeout: cancelIsTimeout,
      mid_exp_aborted: midExpAborted,
      disp_after_exp: dispAfterExp,
      exp_code: expReason?.code,
      exp_ms: expReason?.timeoutMs,
      pulse_resolved: pulseResolved,
      r1_val: r1.value,
      concurrent_err: concurrentErr,
      disposed_err: disposedErr,
      hang_err_code: hangErrCode,
      active_after_hang: activeAfterHang,
    })
  } finally {
    ft.restore()
  }

  casePass(c)
}

class ProbeLayer implements ScopeLayer {
  readonly named: NamedEntries<number>
  readonly anonymous = new AnonymousEntries<{ tag: string }>()
  constructor(scope: ScopeKey | undefined) {
    this.named = new NamedEntries(name => new Error(`${scope === undefined ? 'global' : 'scoped'} dup: ${name}`))
  }
  isEmpty(): boolean {
    return this.named.isEmpty() && this.anonymous.isEmpty()
  }
}

async function runCase3(): Promise<void> {
  const c = 'case_3_v03_scope_chain_target_and_layers'
  const ctx = new Context()
  const preset = { id: 'preset' }
  const agent = { id: 'agent' }
  const other = { id: 'other' }
  const presetScope = createScope(ctx, preset)
  const agentScope = createScope(ctx, agent, { parent: preset })
  const otherScope = createScope(ctx, other)

  const unscopedOk = scopeOf(ctx) === undefined
  const presetOk = scopeOf(presetScope.ctx) === preset && scopeOf(presetScope.ctx.extend({})) === preset
  const agentOk = scopeOf(agentScope.ctx) === agent
  const parentOk = scopeParentOf(agent) === preset && scopeParentOf(preset) === undefined
  const chainIds = scopeChainOf(agent).map((k: any) => k.id)
  let cycleThrew = false
  try { bindScopeParent(preset, agent) } catch { cycleThrew = true }
  let rebindThrew = false
  try { bindScopeParent(agent, other) } catch { rebindThrew = true }

  const seenAgent: string[] = []
  const seenPreset: string[] = []
  const seenGlobalOnly: string[] = []
  ctx.on('probe/event' as never, (() => { seenAgent.push('untagged') }) as never)
  presetScope.ctx.on('probe/event' as never, (() => { seenAgent.push('preset') }) as never)
  agentScope.ctx.on('probe/event' as never, (() => { seenAgent.push('agent') }) as never)
  otherScope.ctx.on('probe/event' as never, (() => { seenAgent.push('other') }) as never)
  otherScope.ctx.on('probe/global' as never, ((v: string) => { seenGlobalOnly.push(v) }) as never, { global: true })

  ;(ctx as any).emit(scopeTarget({}, agent), 'probe/event')
  const carrier = scopeTarget(agent, agent)
  const isCarrierOk = isScopeCarrier(carrier) && carrierKeyOf(carrier) === agent && !isScopeCarrier(agent) && !('id' in carrier)

  let receiverMatches = false
  const base = {
    [Context.filter](this: object): boolean {
      receiverMatches = this === base
      return false
    },
  }
  const vetoed: string[] = []
  ctx.on('probe/veto' as never, (() => { vetoed.push('hit') }) as never)
  ;(ctx as any).emit(scopeTarget(base, agent), 'probe/veto')

  ctx.on('probe/up' as never, (() => { seenPreset.push('untagged') }) as never)
  presetScope.ctx.on('probe/up' as never, (() => { seenPreset.push('preset') }) as never)
  agentScope.ctx.on('probe/up' as never, (() => { seenPreset.push('agent') }) as never)
  ;(ctx as any).emit(scopeTarget({}, preset), 'probe/up')
  ;(ctx as any).emit(scopeTarget({}, other), 'probe/global', 'foreign')

  // Order of composite teardown via rawDispose
  const teardownOrder: string[] = []
  let nestedDispose!: () => Promise<void> | void
  await ctx.plugin((inner: Context) => {
    nestedDispose = inner.effect(function* () {
      yield () => { teardownOrder.push('outer') }
      const nested = createScope(inner, { id: 'nested' })
      nested.ctx.effect(() => () => { teardownOrder.push('scope') })
      yield nested.rawDispose
      yield () => { teardownOrder.push('inner') }
    })
  })
  await nestedDispose()

  trace(c, 1, 'scope_hierarchy_and_target', {
    unscoped_ok: unscopedOk,
    preset_ok: presetOk,
    agent_ok: agentOk,
    parent_ok: parentOk,
    chain_ids: chainIds,
    cycle_threw: cycleThrew,
    rebind_threw: rebindThrew,
    seen_agent: [...seenAgent].sort(),
    seen_preset: [...seenPreset].sort(),
    seen_global: seenGlobalOnly,
    is_carrier_ok: isCarrierOk,
    receiver_matches: receiverMatches,
    vetoed_len: vetoed.length,
    teardown_order: teardownOrder,
  })

  // Step 2: NamedEntries / AnonymousEntries / ScopedLayers
  const entries = new NamedEntries<number>(name => new Error(`dup:${name}`))
  const uA = entries.insert('a', 1)
  const it = entries.values()
  const firstStep = it.next()
  const uB = entries.insert('b', 2)
  const restAfterB = [...it]
  let dupThrew = false
  try { entries.insert('a', 9) } catch { dupThrew = true }
  uA()
  entries.insert('a', 3)
  uA()
  const namedAfterIdemUndo = [...entries.entries()]
  uB()

  const entriesDrain = new NamedEntries<number>(n => new Error(n))
  const uD = entriesDrain.insert('first', 10)
  const itDrain = entriesDrain.values()
  const d0 = itDrain.next().value
  uD()
  entriesDrain.insert('second', 20)
  const d1Done = itDrain.next().done === true
  const d2Vals = [...entriesDrain.values()]

  const anon = new AnonymousEntries<{ tag: string }>()
  const obj1 = { tag: 'same' }
  const ua1 = anon.append(obj1)
  const ua2 = anon.append(obj1)
  const anonLenBefore = [...anon.values()].length
  ua1()
  ua1()
  const anonLenMid = [...anon.values()].length
  ua2()
  const anonEmptyAfter = anon.isEmpty()

  const events: string[] = []
  let notifyCount = 0
  const createdScopes: Array<string> = []
  const layers = new ScopedLayers(
    (s: any) => {
      createdScopes.push(s === undefined ? 'global' : String(s.id))
      return new ProbeLayer(s)
    },
    () => {
      events.push('notify')
      notifyCount += 1
      if (notifyCount === 2) throw new Error('notify boom')
    },
  )
  layers.global.named.insert('x', 1)
  layers.global.named.insert('shared', 1)
  const dPres = layers.effect(presetScope.ctx, l => l.named.insert('shared', 2), { label: 's.preset', notify: false })
  const dAg = layers.effect(agentScope.ctx, l => l.named.insert('shared', 3), { label: 's.agent', notify: false })
  const mergedBefore = [...layers.merge(agent, l => l.named)]
  const dGlobal = layers.effect(ctx, (l) => {
    events.push('action')
    const u = l.named.insert('g', 9)
    return () => { events.push('undo'); u() }
  }, { label: 's.global' })

  let rollbackMsg = ''
  try {
    layers.effect(otherScope.ctx, (l) => {
      const u = l.named.insert('rb', 99)
      return () => { events.push('rb_undo'); u() }
    }, { label: 's.rollback' })
  } catch (e) {
    rollbackMsg = (e as Error).message
  }
  const otherPeekAfterRollback = layers.peek(other) === undefined
  dGlobal()
  dAg()
  dPres()
  const agentPeekAfterReclaim = layers.peek(agent) === undefined

  await Promise.all([presetScope.dispose(), agentScope.dispose(), otherScope.dispose()])
  await ctx.fiber.dispose()

  trace(c, 2, 'named_anon_entries_and_scoped_layers', {
    live_first: firstStep.value,
    live_rest: restAfterB,
    dup_threw: dupThrew,
    named_after_idem: namedAfterIdemUndo,
    drain_seq: [d0, d1Done, d2Vals],
    anon_counts: [anonLenBefore, anonLenMid, anonEmptyAfter],
    created_scopes: createdScopes,
    merged_before: mergedBefore,
    rollback_msg: rollbackMsg,
    events,
    other_peek_after_rb: otherPeekAfterRollback,
    agent_peek_reclaimed: agentPeekAfterReclaim,
  })

  casePass(c)
}

async function runCase4(): Promise<void> {
  const c = 'case_4_v04_deepseek_extensions_registry_prepare_and_accept'
  const ctx = new Context()
  await ctx.plugin(DeepSeekLlmApiExtensionRegistry)
  const warnings: string[] = []
  ctx.logger.exporter({
    levels: { default: LoggerLevel.WARN },
    export: (msg: any) => {
      if (msg.type === 'warn') warnings.push(String(msg.args[0]))
    },
  })

  let blankErr = false
  try { ctx.deepseekLlmApiExtensions.register('  ' as 'test_alpha', { prepare: () => undefined }) } catch { blankErr = true }

  const owner = ctx.extend()
  const dispAlpha = owner.deepseekLlmApiExtensions.register('test_alpha', {
    prepare: () => ({ value: { value: 'one' } }),
  })
  let dupErr = false
  try { ctx.deepseekLlmApiExtensions.register('test_alpha', { prepare: () => ({ value: { value: 'two' } }) }) } catch { dupErr = true }
  await dispAlpha()

  const mutable = { value: 'original' }
  const seenReqIds: Array<string | undefined> = []
  ctx.deepseekLlmApiExtensions.register('test_alpha', {
    prepare: (req: DeepSeekLlmApiExtensionRequest) => {
      seenReqIds.push(req.sessionId)
      return { value: mutable }
    },
  })
  ctx.deepseekLlmApiExtensions.register('test_beta', {
    prepare: () => ({ value: [1, 2, 3] }),
  })
  const dBad = owner.deepseekLlmApiExtensions.register('bad_field' as 'test_alpha', {
    prepare: () => { throw new Error('boom') },
  })
  const dUndef = owner.deepseekLlmApiExtensions.register('undef_field' as 'test_beta', {
    prepare: () => undefined,
  })

  const ctrl = new AbortController()
  const prep1 = await ctx.deepseekLlmApiExtensions.prepare({
    body: { model: 'deepseek-chat' },
    sessionId: 'sess-1',
    signal: ctrl.signal,
  })
  const prep2 = await ctx.deepseekLlmApiExtensions.prepare({
    body: { model: 'deepseek-chat' },
    sessionId: 'sess-2',
    signal: ctrl.signal,
  })
  mutable.value = 'mutated'

  await dBad()
  await dUndef()

  // Abortable cancellation check
  const ctrlHang = new AbortController()
  const dHang = owner.deepseekLlmApiExtensions.register('hang_field' as 'test_alpha', {
    prepare: () => new Promise(() => {}),
  })
  const pendingHang = ctx.deepseekLlmApiExtensions.prepare({ body: {}, signal: ctrlHang.signal })
  const abortSentinel = new Error('cancelled during prepare')
  ctrlHang.abort(abortSentinel)
  let hangRejSame = false
  try {
    await pendingHang
  } catch (e) {
    hangRejSame = e === abortSentinel
  }
  await dHang()

  trace(c, 1, 'registry_register_prepare_clone_freeze', {
    blank_err: blankErr,
    dup_err: dupErr,
    fields_null_proto: Object.getPrototypeOf(prep1.fields) === null,
    fields_frozen: Object.isFrozen(prep1.fields) && Object.isFrozen(prep1.fields.test_alpha) && Object.isFrozen(prep1.fields.test_beta),
    fields_keys: Object.keys(prep1.fields).sort(),
    alpha_snapshot: prep1.fields.test_alpha,
    beta_snapshot: prep1.fields.test_beta,
    seen_req_ids: seenReqIds,
    warn_count_after_two: warnings.length,
    hang_rej_same: hangRejSame,
    prep2_same_alpha: prep2.fields.test_alpha,
  })

  // Step 2: receiver preservation, idempotence, single error verbatim vs AggregateError
  const ctx2 = new Context()
  await ctx2.plugin(DeepSeekLlmApiExtensionRegistry)
  let receiverMatch = false
  let acceptCalls = 0
  ctx2.deepseekLlmApiExtensions.register('test_alpha', {
    prepare: () => {
      const res = {
        value: { value: 'v' },
        accept(this: unknown) {
          acceptCalls += 1
          receiverMatch = this === res
        },
      }
      return res
    },
  })
  const pOk = await ctx2.deepseekLlmApiExtensions.prepare({ body: {}, signal: new AbortController().signal })
  const acceptFn = pOk.accept
  const ap1 = acceptFn()
  const ap2 = acceptFn()
  await Promise.all([ap1, ap2])

  // Single error verbatim
  const ctxSingle = new Context()
  await ctxSingle.plugin(DeepSeekLlmApiExtensionRegistry)
  const singleErr = new Error('single failure')
  ctxSingle.deepseekLlmApiExtensions.register('test_alpha', {
    prepare: () => ({ value: { value: 'x' }, accept: () => { throw singleErr } }),
  })
  ctxSingle.deepseekLlmApiExtensions.register('test_beta', {
    prepare: () => undefined,
  })
  const pSingle = await ctxSingle.deepseekLlmApiExtensions.prepare({ body: {}, signal: new AbortController().signal })
  let singleRejSame = false
  try { await pSingle.accept() } catch (e) { singleRejSame = e === singleErr }

  // Multi error AggregateError settling all callbacks
  const ctxMulti = new Context()
  await ctxMulti.plugin(DeepSeekLlmApiExtensionRegistry)
  let laterRan = false
  ctxMulti.deepseekLlmApiExtensions.register('test_alpha', {
    prepare: () => ({ value: { value: 'a' }, accept: () => { throw new Error('alpha fail') } }),
  })
  ctxMulti.deepseekLlmApiExtensions.register('test_beta', {
    prepare: () => ({ value: [1], accept: () => { laterRan = true; throw new Error('beta fail') } }),
  })
  const pMulti = await ctxMulti.deepseekLlmApiExtensions.prepare({ body: {}, signal: new AbortController().signal })
  let aggName = ''
  let aggMsgs: string[] = []
  try {
    await pMulti.accept()
  } catch (e: any) {
    aggName = String(e?.name)
    aggMsgs = Array.isArray(e?.errors) ? e.errors.map((x: any) => String(x?.message)) : []
  }

  await Promise.all([ctx.fiber.dispose(), ctx2.fiber.dispose(), ctxSingle.fiber.dispose(), ctxMulti.fiber.dispose()])

  trace(c, 2, 'registry_accept_settlement_and_this', {
    same_accept_promise: ap1 === ap2,
    accept_calls: acceptCalls,
    receiver_match: receiverMatch,
    single_rej_same: singleRejSame,
    later_ran: laterRan,
    agg_name: aggName,
    agg_msgs: aggMsgs,
  })

  casePass(c)
}

async function main(): Promise<void> {
  runCase1()
  await runCase2()
  await runCase3()
  await runCase4()
  rawStdoutLog('ALL_SPEC_PASS|4')
}

void main()
