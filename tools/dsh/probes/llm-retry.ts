import { Context } from '@deepseek-ai/cordis'
import SessionStore, { SessionId } from '@deepseek-ai/dsh-session'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import AgentRegistry from '@deepseek-ai/dsh-agent'
import { resolveRetryPolicy, type LlmFailure, type ResolvedRetryPolicy } from '@deepseek-ai/dsh-llm'
import * as retry from '@deepseek-ai/dsh-llm-retry'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

async function captureAsyncMsg(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn()
    return 'DID_NOT_THROW'
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

async function createBase() {
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(AgentRegistry)
  return ctx
}

function makeAgent(ctx: Context, id: string) {
  const session = ctx.sessions.create(SessionId(id))
  return { session }
}

async function fireError(
  ctx: Context,
  agent: { session: ReturnType<Context['sessions']['create']> },
  provider: string,
  failure: LlmFailure,
  retryPolicy: ResolvedRetryPolicy | undefined,
  signal: AbortSignal,
  turn = 1,
  step = 1,
  downstream?: () => Promise<unknown>,
) {
  return ctx.waterfall(
    'agent/request-error',
    { agent: agent as never, turn, step, provider, failure, retryPolicy, signal } as never,
    (async () => (downstream ? downstream() : { kind: 'downstream' })) as never,
  )
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_config_validation_and_projection_idempotence'
  const ctx = await createBase()
  const rpErr = await captureAsyncMsg(() => retry.apply(ctx, { retryPolicy: {} } as never))
  const ukErr = await captureAsyncMsg(() => retry.apply(ctx, { foo: 1 } as never))
  trace(c, 1, 'config_meta_and_validation', {
    name: retry.name,
    inject: [...retry.inject],
    retryPolicyErr: rpErr,
    unknownKeyErr: ukErr,
  })

  // Capture projection registration directly to verify idempotence & reset.
  const ctx2 = await createBase()
  let capturedDef: {
    init: () => Record<string, { retry: number; retryId: string }>
    apply: (s: Record<string, { retry: number; retryId: string }>, e: Record<string, unknown>) => Record<string, { retry: number; retryId: string }>
  } | undefined
  const origReg = ctx2.sessionProjections.register.bind(ctx2.sessionProjections)
  ctx2.sessionProjections.register = ((def: typeof capturedDef) => {
    capturedDef = def
    return origReg(def as never)
  }) as never
  await retry.apply(ctx2, {})
  const s0 = capturedDef!.init()
  const evRetry = {
    type: 'llm/retry',
    data: {
      retryId: retry.RetryId('id-1'),
      turn: 1,
      step: 1,
      provider: 'p1',
      mode: 'normal',
      policyKey: 'pk',
      retry: 1,
      maxRetries: 2,
      delayMs: 0,
      failure: { message: 'm', code: 'RATE_LIMIT' },
    },
  }
  const s1 = capturedDef!.apply(s0, evRetry)
  const s2 = capturedDef!.apply(s1, evRetry)
  const s3 = capturedDef!.apply(s1, { type: 'step/start', data: { turn: 1, step: 2 } })
  const s4 = capturedDef!.apply(s1, { type: 'turn/end', data: { turn: 1 } })
  trace(c, 2, 'projection_idempotence_and_reset', {
    hasEntryAfterRetry: Object.keys(s1).length === 1,
    sameRefOnDup: s1 === s2,
    emptyAfterStepStart: Object.keys(s3).length === 0,
    emptyAfterTurnEnd: Object.keys(s4).length === 0,
  })
  await ctx2.fiber.dispose()
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_normal_retry_backoff_budget_and_retry_after'
  const ctx = await createBase()
  const fiber = ctx.plugin(retry, {})
  await fiber.await()
  const ag = makeAgent(ctx, 's-c2')
  const policy = resolveRetryPolicy({
    mode: 'normal',
    maxRetries: 2,
    retryableCodes: ['RATE_LIMIT', 'EMPTY_RESPONSE'],
    backoff: { initialDelayMs: 1, maxDelayMs: 100, jitterRatio: 0.2 },
  }, 'test')
  const ac = new AbortController()
  const r1 = await fireError(ctx, ag, 'mock', { message: 'rl', code: 'RATE_LIMIT' }, policy, ac.signal)
  const r2 = await fireError(ctx, ag, 'mock', { message: 'er', code: 'EMPTY_RESPONSE' }, policy, ac.signal)
  const r3 = await fireError(ctx, ag, 'mock', { message: 'rl2', code: 'RATE_LIMIT' }, policy, ac.signal)
  const evs1 = ag.session.snapshotEvents().filter(e => e.type === 'llm/retry' || e.type === 'llm/retry-started')
  const r1Id = (evs1[0]?.data as { retryId?: string })?.retryId
  const r2Id = (evs1[2]?.data as { retryId?: string })?.retryId
  trace(c, 1, 'normal_budget_and_same_retry_id', {
    r1Kind: (r1 as { kind?: string })?.kind ?? null,
    r2Kind: (r2 as { kind?: string })?.kind ?? null,
    r3Kind: (r3 as { kind?: string })?.kind ?? null,
    eventCount: evs1.length,
    sameRetryId: r1Id !== undefined && r1Id === r2Id,
    hasMaxRetriesField: 'maxRetries' in (evs1[0]?.data ?? {}),
  })

  ag.session.append('step/start', { turn: 1, step: 2 })
  const rNon = await fireError(ctx, ag, 'mock', { message: 'auth', code: 'AUTH_ERROR' }, policy, ac.signal, 1, 2)
  const rOver = await fireError(ctx, ag, 'mock', { message: 'rl', code: 'RATE_LIMIT', providerRetryAfterMs: 101 }, policy, ac.signal, 1, 2)
  const rOk = await fireError(ctx, ag, 'mock', { message: 'rl', code: 'RATE_LIMIT', providerRetryAfterMs: 5 }, policy, ac.signal, 1, 2)
  const lastRetry = ag.session.snapshotEvents().findLast(e => e.type === 'llm/retry')
  trace(c, 2, 'normal_non_retryable_and_retry_after', {
    nonRetryableKind: (rNon as { kind?: string })?.kind ?? null,
    overCapKind: (rOver as { kind?: string })?.kind ?? null,
    boundedKind: (rOk as { kind?: string })?.kind ?? null,
    boundedDelayMs: lastRetry?.type === 'llm/retry' ? lastRetry.data.delayMs : null,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_always_mode_downstream_delegation_and_over_cap'
  const ctx = await createBase()
  let warns = 0
  ctx.logger.warn = (() => { warns += 1 }) as never
  const fiber = ctx.plugin(retry, {})
  await fiber.await()
  const ag = makeAgent(ctx, 's-c3')
  const policy = resolveRetryPolicy({
    mode: 'always',
    backoff: { initialDelayMs: 1, maxDelayMs: 100, jitterRatio: 0 },
  }, 'test')
  const ac = new AbortController()
  const rDown = await fireError(
    ctx,
    ag,
    'mock',
    { message: 'e', code: 'X' },
    policy,
    ac.signal,
    1,
    1,
    async () => ({ kind: 'retry' }),
  )
  const countAfterDown = ag.session.snapshotEvents().filter(e => e.type === 'llm/retry').length
  const rWarn = await fireError(
    ctx,
    ag,
    'mock',
    { message: 'e2', code: 'X' },
    policy,
    ac.signal,
    1,
    1,
    async () => { throw new Error('boom') },
  )
  const retryEv = ag.session.snapshotEvents().findLast(e => e.type === 'llm/retry')
  trace(c, 1, 'always_downstream_and_error_fallback', {
    downstreamKind: (rDown as { kind?: string })?.kind ?? null,
    retryEventsAfterDownstream: countAfterDown,
    fallbackKind: (rWarn as { kind?: string })?.kind ?? null,
    warnCount: warns,
    hasMaxRetriesField: retryEv !== undefined && 'maxRetries' in retryEv.data,
  })

  const rOver1 = await fireError(ctx, ag, 'mock', { message: 'e3', code: 'X', providerRetryAfterMs: 500 }, policy, ac.signal, 1, 1)
  const rOver2 = await fireError(ctx, ag, 'mock', { message: 'e4', code: 'X', providerRetryAfterMs: 500 }, policy, ac.signal, 1, 1)
  const retryEvs = ag.session.snapshotEvents().filter(e => e.type === 'llm/retry')
  const lastRetry = retryEvs.at(-1)
  trace(c, 2, 'always_over_cap_and_unbounded', {
    over1Kind: (rOver1 as { kind?: string })?.kind ?? null,
    over2Kind: (rOver2 as { kind?: string })?.kind ?? null,
    retryCount: retryEvs.length,
    lastDelayMs: lastRetry?.type === 'llm/retry' ? lastRetry.data.delayMs : null,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_cancellation_and_plugin_disposal_drain'
  const ctx = await createBase()
  const fiber = ctx.plugin(retry, {})
  await fiber.await()
  const ag = makeAgent(ctx, 's-c4')
  const policy = resolveRetryPolicy({
    mode: 'normal',
    maxRetries: 2,
    retryableCodes: ['RATE_LIMIT'],
    backoff: { initialDelayMs: 5000, maxDelayMs: 5000, jitterRatio: 0 },
  }, 'test')
  const preAb = new AbortController()
  preAb.abort(new Error('already'))
  const rPre = await fireError(ctx, ag, 'mock', { message: 'rl', code: 'RATE_LIMIT' }, policy, preAb.signal)
  const preEvents = ag.session.snapshotEvents().filter(e => e.type === 'llm/retry').length

  const ac = new AbortController()
  const pTurn = fireError(ctx, ag, 'mock', { message: 'rl', code: 'RATE_LIMIT' }, policy, ac.signal)
  await new Promise(r => setImmediate(r))
  ac.abort(new Error('cancel'))
  const rAbort = await pTurn
  const evsAfterAbort = ag.session.snapshotEvents()
  trace(c, 1, 'pre_aborted_and_turn_abort_during_backoff', {
    preAbortedUndef: rPre === undefined,
    preEvents,
    abortUndef: rAbort === undefined,
    retryCount: evsAfterAbort.filter(e => e.type === 'llm/retry').length,
    startedCount: evsAfterAbort.filter(e => e.type === 'llm/retry-started').length,
  })

  ag.session.append('step/start', { turn: 1, step: 2 })
  const ac2 = new AbortController()
  const pDisp = fireError(ctx, ag, 'mock', { message: 'rl', code: 'RATE_LIMIT' }, policy, ac2.signal, 1, 2)
  await new Promise(r => setImmediate(r))
  await fiber.dispose()
  const rDisp = await pDisp
  const evsAfterDisp = ag.session.snapshotEvents()
  trace(c, 2, 'plugin_dispose_aborts_and_drains', {
    dispUndef: rDisp === undefined,
    retryCount: evsAfterDisp.filter(e => e.type === 'llm/retry').length,
    startedCount: evsAfterDisp.filter(e => e.type === 'llm/retry-started').length,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
