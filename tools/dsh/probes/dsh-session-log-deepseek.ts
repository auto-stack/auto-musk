// Behavioral trace probe for PLAN-163 (`@deepseek-ai/dsh-session-log-deepseek`).
import { Context } from '@deepseek-ai/cordis'
import SessionStore, { SessionId, SessionSeq, type SessionEvent } from '@deepseek-ai/dsh-session'
import DeepSeekLlmApiExtensionRegistry from '@deepseek-ai/dsh-deepseek-llm-api-extensions'
import * as SessionLogDeepSeek from '@deepseek-ai/dsh-session-log-deepseek'

const SIGNAL = new AbortController().signal

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function case1(): Promise<void> {
  const cid = 'case_1_metadata_config_and_incremental_upload'
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  await ctx.plugin(DeepSeekLlmApiExtensionRegistry)
  await ctx.plugin(SessionLogDeepSeek, { enabled: true })

  const session = ctx.sessions.create(SessionId('sld-1'), { meta: { cwd: '/repo' } })
  session.append('turn/start', { turn: 1 })
  session.append('step/start', { turn: 1, step: 1 })
  const p1 = await ctx.deepseekLlmApiExtensions.prepare({
    body: { messages: [] },
    signal: SIGNAL,
    sessionId: session.id,
  })
  const f1Field = p1.fields.dsh_session_log as Record<string, unknown>
  await p1.accept()
  const after1 = SessionLogDeepSeek.acceptedThrough(session)

  session.append('step/end', { turn: 1, step: 1 })
  const p2 = await ctx.deepseekLlmApiExtensions.prepare({
    body: { messages: [] },
    signal: SIGNAL,
    sessionId: session.id,
  })
  const f2Field = p2.fields.dsh_session_log as Record<string, unknown>

  emit(cid, 1, 'meta_and_first_upload', {
    name: SessionLogDeepSeek.name,
    inject: SessionLogDeepSeek.inject,
    defaultMaxBytes: SessionLogDeepSeek.Config({}).maxBytes,
    defaultEnabled: SessionLogDeepSeek.Config({}).enabled.get(),
    afterSeq1: f1Field.afterSeq,
    throughSeq1: f1Field.throughSeq,
    eventTypes1: (f1Field.events as Array<{ type: string }>).map(e => e.type),
    cwd: (f1Field.session as { cwd?: string }).cwd,
  })
  emit(cid, 2, 'second_incremental_upload', {
    afterAccept1: after1,
    afterSeq2: f2Field.afterSeq,
    throughSeq2: f2Field.throughSeq,
    eventTypes2: (f2Field.events as Array<{ type: string }>).map(e => e.type),
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_exclusions_disabled_and_opaque'
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  await ctx.plugin(DeepSeekLlmApiExtensionRegistry)
  const cfg = SessionLogDeepSeek.Config({ enabled: true })
  new SessionLogDeepSeek.SessionLogDeepSeekService(ctx, cfg)
  const session = ctx.sessions.create(SessionId('sld-2'), {
    seed: [{
      type: 'extension/opaque',
      seq: SessionSeq(0),
      time: 10,
      data: { nested: [null, true] },
      ignorable: true,
      surfaceOp: { opaque: ['keep'] },
    } as unknown as SessionEvent],
  })

  const disposeExcl = ctx.sessionLogDeepSeek.registerExclusion(req => req.purpose === 'skip-me')
  const skipped = await ctx.deepseekLlmApiExtensions.prepare({
    body: { messages: [] },
    signal: SIGNAL,
    sessionId: session.id,
    purpose: 'skip-me',
  })
  await disposeExcl()
  const afterDispose = await ctx.deepseekLlmApiExtensions.prepare({
    body: { messages: [] },
    signal: SIGNAL,
    sessionId: session.id,
    purpose: 'skip-me',
  })
  const field = afterDispose.fields.dsh_session_log as {
    session: { seedLength?: number }
    events: Array<{ type: string; ignorable?: boolean; surfaceOp?: unknown }>
  }
  ;(cfg.enabled as unknown as Record<symbol, (v: boolean) => void>)[Symbol.for('cosmokit.volatile.write')](false)
  const disabled = await ctx.deepseekLlmApiExtensions.prepare({
    body: { messages: [] },
    signal: SIGNAL,
    sessionId: session.id,
  })

  emit(cid, 1, 'exclusion_and_disabled', {
    skippedPresent: 'dsh_session_log' in skipped.fields,
    afterDisposePresent: 'dsh_session_log' in afterDispose.fields,
    disabledPresent: 'dsh_session_log' in disabled.fields,
  })
  emit(cid, 2, 'opaque_and_seed_length', {
    seedLength: field.session.seedLength,
    events: field.events.map(e => (
      e.type === 'session/end-seed' && typeof (e as { time?: unknown }).time === 'number'
        ? { ...e, time: 'wall-clock' }
        : e
    )),
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_max_bytes_warning_and_malformed'
  const ctx = new Context()
  const warnings: string[] = []
  ctx.logger.warn = (msg: string) => { warnings.push(msg) }
  await ctx.plugin(SessionStore)
  await ctx.plugin(DeepSeekLlmApiExtensionRegistry)
  await ctx.plugin(SessionLogDeepSeek, { enabled: true, maxBytes: 10 })
  const session = ctx.sessions.create(SessionId('sld-3'))
  session.append('turn/start', { turn: 1 })
  const w1 = await ctx.deepseekLlmApiExtensions.prepare({
    body: { messages: [] },
    signal: SIGNAL,
    sessionId: session.id,
  })
  const w2 = await ctx.deepseekLlmApiExtensions.prepare({
    body: { messages: [] },
    signal: SIGNAL,
    sessionId: session.id,
  })

  let badFmtThrew = false
  try {
    const fakeSession = {
      id: SessionId('bad-fmt'),
      seq: SessionLogOffsetLike(1),
      header: { version: 4, id: SessionId('bad-fmt'), createdAt: 1, isSeeded: false },
      eventAt: () => ({
        type: 'session-log-deepseek/delivery-accepted',
        seq: SessionSeq(0),
        time: 1,
        data: { sessionId: 'bad-fmt', throughSeq: 0, sessionFormatVersion: -1 },
      }),
    }
    SessionLogDeepSeek.acceptedThrough(fakeSession as never)
  } catch (err) {
    badFmtThrew = err instanceof Error && err.message.includes('malformed acceptance format version')
  }

  emit(cid, 1, 'max_bytes_block', {
    w1Present: 'dsh_session_log' in w1.fields,
    w2Present: 'dsh_session_log' in w2.fields,
    warningCount: warnings.length,
    mentionsMaxBytes: warnings[0]?.includes('above maxBytes 10') ?? false,
  })
  emit(cid, 2, 'malformed_watermark', {
    badFmtThrew,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

function SessionLogOffsetLike(n: number): number { return n }

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  console.log('ALL_SPEC_PASS|3')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
