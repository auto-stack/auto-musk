import { Context } from '@deepseek-ai/cordis'
import { createScope } from '@deepseek-ai/dsh-scope'
import { SESSION_FORMAT_VERSION, Session, SessionId } from '@deepseek-ai/dsh-session'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ApprovalService, { APPROVAL_POLICIES, ApprovalRequestId, setApprovalPolicy } from '@deepseek-ai/dsh-user-approval'
import type { ApprovalOutcome } from '@deepseek-ai/dsh-user-approval'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

function makeSession(id: string): Session {
  const sid = SessionId(id)
  return new Session(sid, undefined, { version: SESSION_FORMAT_VERSION, id: sid, createdAt: 0, isSeeded: false })
}

function makeAgent(session: Session, notices: string[]): Record<string, unknown> {
  return {
    session,
    inject(msg: { content: Array<{ type: string; text?: string }> }) {
      notices.push(msg.content[0]?.text ?? '')
    },
  }
}

function errNameAndHasMsg(err: unknown): { name: string; hasMsg: boolean } {
  const e = err as { name?: string; message?: string }
  return { name: e.name ?? '', hasMsg: Boolean(e.message && e.message.length > 0) }
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_vocabulary_policy_and_projection'
  const rid = ApprovalRequestId('req-123')
  const sess = makeSession('s1')
  let badThrew = false
  let badName = ''
  try {
    setApprovalPolicy(sess, 'always' as never)
  } catch (e) {
    badThrew = true
    badName = (e as { name?: string }).name ?? ''
  }
  setApprovalPolicy(sess, 'never')
  setApprovalPolicy(sess, 'ask')
  const evs = sess.snapshotEvents()
  const evTypes = evs.map(e => e.type)
  const evPols = evs.map(e => (e.data as { policy?: string }).policy ?? '')
  trace(c, 1, 'vocabulary_and_set_policy', {
    rid,
    policies: [...APPROVAL_POLICIES],
    badThrew,
    badName,
    evTypes,
    evPols,
  })

  const ctx = new Context()
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(ApprovalService, { policy: 'ask' })
  const ovBefore = ctx.approval.overrideOf(sess) ?? 'none'
  const s2 = makeSession('s2')
  const ovEmpty = ctx.approval.overrideOf(s2) ?? 'none'
  s2.append('turn/start', { turn: 1 } as never)
  s2.append('turn/end', { turn: 1, reason: { kind: 'completed' } } as never)
  const notices: string[] = []
  const agent = makeAgent(s2, notices)
  ctx.approval.setPolicy(agent as never, 'never')
  ctx.approval.setPolicy(agent as never, 'never')
  const ovAfter = ctx.approval.overrideOf(s2) ?? 'none'
  trace(c, 2, 'override_and_idempotence', {
    ovBefore,
    ovEmpty,
    ovAfter,
    noticeCount: notices.length,
    noticeText: notices[0] ?? '',
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_service_prompt_context_and_config'
  const ctx = new Context()
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(SystemPrompt, { includeHarnessIdentity: false })
  await ctx.plugin(ApprovalService, { policy: 'ask' })

  const notices: string[] = []
  const sess = makeSession('sp1')
  const agent = makeAgent(sess, notices)

  const bareAssembled = await ctx.systemPrompt.assemble()
  const bareCtx = bareAssembled.contexts.find(x => x.name === 'approval:policy')
  const askAssembled = await ctx.systemPrompt.assemble({ agent: agent as never })
  const askCtx = askAssembled.contexts.find(x => x.name === 'approval:policy')

  trace(c, 1, 'prompt_context_ask_and_bare', {
    order: ctx.systemPrompt.getContextOrder('APPROVAL_POLICY'),
    barePresent: bareCtx !== undefined,
    askHasEnabled: (askCtx?.text ?? '').includes('enabled'),
    askOrder: askCtx?.order ?? -1,
  })

  ctx.approval.setPolicy(agent as never, 'never')
  const neverAssembled = await ctx.systemPrompt.assemble({ agent: agent as never })
  const neverCtx = neverAssembled.contexts.find(x => x.name === 'approval:policy')
  ctx.approval.setPolicy(agent as never, 'ask')
  trace(c, 2, 'prompt_context_never_and_switch_notices', {
    neverHasDisabled: (neverCtx?.text ?? '').includes('disabled'),
    noticeCount: notices.length,
    notices,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_request_audit_waterfall_and_containment'
  const ctx = new Context()
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(ApprovalService, { policy: 'ask' })

  const sess = makeSession('r1')
  const agent = makeAgent(sess, [])
  let idleErr = { name: '', hasMsg: false }
  try {
    await ctx.approval.request({ agent: agent as never, toolName: 'bash' })
  } catch (e) {
    idleErr = errNameAndHasMsg(e)
  }
  const eventsAfterIdle = sess.snapshotEvents().length

  sess.append('turn/start', { turn: 1 } as never)
  const unavail = await ctx.approval.request({ agent: agent as never, toolName: 'bash' })
  const snap0 = sess.snapshotEvents()
  const asked0 = snap0[1]?.data as Record<string, unknown>
  const decided0 = snap0[2]?.data as Record<string, unknown>
  const idMatch0 = asked0?.id === decided0?.id && typeof asked0?.id === 'string' && String(asked0.id).length > 0
  const omittedOpt = !('callId' in (asked0 ?? {})) && !('reason' in (asked0 ?? {}))

  const off1 = ctx.on('approval/request', async (_req, _next) => {
    throw new Error('boom sync')
  })
  const syncThrowOutcome = await ctx.approval.request({ agent: agent as never, toolName: 'edit', reason: 'why' })
  off1()

  const off2 = ctx.on('approval/request', async (_req, _next) => {
    return 'bogus' as ApprovalOutcome
  })
  const rogueOutcome = await ctx.approval.request({ agent: agent as never, toolName: 'edit' })
  off2()

  trace(c, 1, 'idle_guard_default_and_containment', {
    idleErr,
    eventsAfterIdle,
    unavail,
    idMatch0,
    omittedOpt,
    syncThrowOutcome,
    rogueOutcome,
  })

  const otherSess = makeSession('r2')
  const otherAgent = makeAgent(otherSess, [])
  const seenTools: string[] = []
  const otherScope = createScope(ctx, otherAgent as never)
  const offForeign = otherScope.ctx.on('approval/request', async (req, _next) => {
    seenTools.push(`foreign:${req.toolName}`)
    return 'allowed-once'
  })
  const matchScope = createScope(ctx, agent as never)
  const offMatch = matchScope.ctx.on('approval/request', async (req, _next) => {
    seenTools.push(`match:${req.toolName}`)
    return 'allowed-once'
  })
  const granted = await ctx.approval.request({ agent: agent as never, toolName: 'write' })
  offMatch()
  offForeign()

  setApprovalPolicy(sess, 'never')
  const offPrepend = ctx.on('approval/request', async (_req, _next) => {
    seenTools.push('prepend:should-not-run')
    return 'allowed-once'
  }, { prepend: true })
  const neverOut = await ctx.approval.request({ agent: agent as never, toolName: 'write' })
  offPrepend()

  trace(c, 2, 'scoped_dispatch_and_never_short_circuit', {
    granted,
    neverOut,
    seenTools,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_abort_signal_and_lifecycle'
  const ctx = new Context()
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(ApprovalService, { policy: 'ask' })

  const sess = makeSession('a1')
  const agent = makeAgent(sess, [])
  sess.append('turn/start', { turn: 1 } as never)

  let askedOnAborted = 0
  const off = ctx.on('approval/request', async () => {
    askedOnAborted += 1
    return 'allowed-once'
  })
  const preAborted = new AbortController()
  preAborted.abort()
  const preOut = await ctx.approval.request({ agent: agent as never, toolName: 'rm', signal: preAborted.signal })
  off()

  trace(c, 1, 'pre_aborted_signal', {
    preOut,
    askedOnAborted,
  })

  let resolveLate: ((v: ApprovalOutcome) => void) | undefined
  const offLate = ctx.on('approval/request', () => new Promise<ApprovalOutcome>((resolve) => {
    resolveLate = resolve
  }))
  const ac = new AbortController()
  const pending = ctx.approval.request({ agent: agent as never, toolName: 'rm', signal: ac.signal })
  await Promise.resolve()
  await Promise.resolve()
  ac.abort()
  const midOut = await pending
  resolveLate?.('allowed-once')
  await Promise.resolve()
  offLate()

  const snapLast = sess.snapshotEvents()
  const lastDecided = snapLast[snapLast.length - 1]?.data as { outcome?: string }
  await ctx.fiber.dispose()
  let afterDisposeUndefined = false
  try {
    afterDisposeUndefined = (ctx as unknown as { approval?: unknown }).approval === undefined
  } catch {
    afterDisposeUndefined = true
  }
  trace(c, 2, 'mid_flight_abort_and_dispose', {
    midOut,
    lastOutcome: lastDecided?.outcome ?? '',
    afterDisposeUndefined,
  })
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
