// Upstream TS behavioral probe for PLAN-156 (`@deepseek-ai/dsh-repeat-tool-reminder`).
import { Context } from '@deepseek-ai/cordis'
import * as repeatReminder from '@deepseek-ai/dsh-repeat-tool-reminder'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function stripMsg(m: { role: string; content: unknown; source: unknown }) {
  return { role: m.role, content: m.content, source: m.source }
}

async function runPost(ctx: Context, agent: object | undefined, toolName: string, args: unknown, baseDecision: Record<string, unknown>) {
  const exec = { callId: 'c1', name: toolName, arguments: args, signal: new AbortController().signal, agent }
  return (ctx as unknown as {
    waterfall(ev: string, e: unknown, r: unknown, next: () => Promise<Record<string, unknown>>): Promise<Record<string, unknown>>
  }).waterfall('tools/post-execute', exec, { content: [], isError: false }, async () => baseDecision)
}

async function runPreStep(ctx: Context, agent: object, kinds: string[]) {
  const messages = kinds.map(kind => ({ source: { kind } }))
  return (ctx as unknown as {
    waterfall(ev: string, payload: unknown, next: () => Promise<unknown>): Promise<unknown>
  }).waterfall('agent/pre-step', { agent, messages }, async () => ({ kind: 'continue' }))
}

async function case1(): Promise<void> {
  const cid = 'case_1_escalation_and_canonical_keys'
  const ctx = new Context()
  const fiber = await ctx.plugin(repeatReminder, { thresholds: [4, 2], include: [], exclude: [], argumentsPreviewChars: 20 })
  const agent = {}
  const d1 = await runPost(ctx, agent, 'read', { b: 2, a: 1 }, { action: 'accept' })
  const d2 = await runPost(ctx, agent, 'read', { a: 1, b: 2 }, { action: 'block', additionalContexts: [{ role: 'user', content: [{ type: 'text', text: 'downstream' }], source: { kind: 'other' } }] })
  const ctxs2 = (d2.additionalContexts as { role: string; content: unknown; source: unknown }[]).map(stripMsg)
  emit(cid, 1, 'gentle_reminder_canonical', {
    name: repeatReminder.name,
    d1HasCtx: 'additionalContexts' in d1,
    d2Action: d2.action,
    d2Ctxs: ctxs2,
  })

  await runPost(ctx, agent, 'read', { a: 1, b: 2 }, { action: 'accept' })
  const d4 = await runPost(ctx, agent, 'read', { b: 2, a: 1 }, { action: 'accept' })
  const d4Ctx = (d4.additionalContexts as { role: string; content: unknown; source: unknown }[]).map(stripMsg)
  emit(cid, 2, 'detailed_reminder_truncated', {
    d4Ctx,
  })
  await fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_filters_isolation_and_reset'
  const ctx = new Context()
  const fiber = await ctx.plugin(repeatReminder, { thresholds: [2], include: ['fs_*', 'bash'], exclude: ['fs_stat'], argumentsPreviewChars: 500 })
  const a1 = {}
  const a2 = {}
  await runPost(ctx, undefined, 'fs_read', { p: 'x' }, { action: 'accept' })
  await runPost(ctx, a1, 'fs_read', { p: 'x' }, { action: 'accept' })
  await runPost(ctx, a1, 'fs_stat', { p: 'y' }, { action: 'accept' }) // excluded: transparent
  await runPost(ctx, a1, 'other', { p: 'z' }, { action: 'accept' }) // not included: transparent
  const hit1 = await runPost(ctx, a1, 'fs_read', { p: 'x' }, { action: 'accept' })
  const iso2 = await runPost(ctx, a2, 'fs_read', { p: 'x' }, { action: 'accept' })
  emit(cid, 1, 'transparent_filters_and_agent_isolation', {
    hit1Triggered: 'additionalContexts' in hit1,
    iso2Triggered: 'additionalContexts' in iso2,
  })

  await runPreStep(ctx, a1, ['repeat-tool-reminder']) // non-user does not reset
  await runPost(ctx, a1, 'bash', { cmd: 'ls' }, { action: 'accept' })
  await runPreStep(ctx, a1, ['user']) // user resets
  const afterReset = await runPost(ctx, a1, 'bash', { cmd: 'ls' }, { action: 'accept' })
  const hitAfter = await runPost(ctx, a1, 'bash', { cmd: 'ls' }, { action: 'accept' })
  emit(cid, 2, 'user_pre_step_resets_chain', {
    afterResetTriggered: 'additionalContexts' in afterReset,
    hitAfterTriggered: 'additionalContexts' in hitAfter,
  })
  await fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_config_validation_fail_loud'
  const tryLoad = async (cfg: Record<string, unknown>): Promise<string> => {
    const ctx = new Context()
    try {
      const f = await ctx.plugin(repeatReminder, cfg)
      await f.dispose()
      return 'OK'
    } catch (e) {
      return (e as Error).message
    }
  }
  emit(cid, 1, 'threshold_errors', {
    empty: await tryLoad({ thresholds: [], include: [], exclude: [], argumentsPreviewChars: 500 }),
    tooLow: await tryLoad({ thresholds: [1], include: [], exclude: [], argumentsPreviewChars: 500 }),
    dup: await tryLoad({ thresholds: [3, 3], include: [], exclude: [], argumentsPreviewChars: 500 }),
  })
  emit(cid, 2, 'preview_cap_error', {
    badCap: await tryLoad({ thresholds: [3], include: [], exclude: [], argumentsPreviewChars: 0 }),
    floatCap: await tryLoad({ thresholds: [3], include: [], exclude: [], argumentsPreviewChars: 2.5 }),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  console.log('ALL_SPEC_PASS|3')
}

main().catch((err) => { console.error(err); process.exit(1) })
