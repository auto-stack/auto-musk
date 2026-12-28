// Behavioral trace probe for PLAN-164 (`@deepseek-ai/dsh-plan-mode`).
import { Context } from '@deepseek-ai/cordis'
import AgentRegistry, { type Agent } from '@deepseek-ai/dsh-agent'
import SessionStore, { SessionId } from '@deepseek-ai/dsh-session'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import CommandRegistry from '@deepseek-ai/dsh-commands'
import { CommandId } from '@deepseek-ai/dsh-commands/brand'
import UserQuestionService from '@deepseek-ai/dsh-user-questions'
import PlanModeController, {
  EXIT_PLAN_MODE,
  planProjectionDefinition,
  resolveConfig,
} from '@deepseek-ai/dsh-plan-mode'

const SIGNAL = new AbortController().signal

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function captureErr(fn: () => unknown): string | null {
  try {
    fn()
    return null
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_config_and_projection_fold'
  const okCfg = resolveConfig({ section: 'Plan carefully.' })
  const cjkCfg = resolveConfig({ section: '  设计 — Plan  ' })
  const missingErr = captureErr(() => resolveConfig({} as never))
  const blankErr = captureErr(() => resolveConfig({ section: '   \t ' }))
  const unknownErr = captureErr(() => resolveConfig({ section: 'ok', extra: 1 } as never))

  const s0 = planProjectionDefinition.init()
  const sNbsp = planProjectionDefinition.apply(s0, {
    type: 'command/run',
    data: { commandId: CommandId('c-nbsp'), name: 'plan', args: '\u00A0off\u3000' },
  } as never)
  const s1 = planProjectionDefinition.apply(s0, {
    type: 'command/run',
    data: { commandId: CommandId('c1'), name: 'plan', args: '' },
  } as never)
  const v1 = planProjectionDefinition.wire.view(s1)
  const s2 = planProjectionDefinition.apply(s1, {
    type: 'command/done',
    data: { commandId: CommandId('c1'), kind: 'success' },
  } as never)
  const v2 = planProjectionDefinition.wire.view(s2)
  const s3 = planProjectionDefinition.apply(s2, {
    type: 'plan/mode',
    data: { active: true },
  } as never)
  const s4 = planProjectionDefinition.apply(s3, {
    type: 'request/header',
    data: {},
  } as never)
  const v4 = planProjectionDefinition.wire.view(s4)

  emit(cid, 1, 'config_validation', {
    exitTool: EXIT_PLAN_MODE,
    okCfg,
    cjkCfg,
    missingThrew: missingErr !== null && missingErr.includes('string `section`'),
    blankThrew: blankErr !== null && blankErr.includes('non-empty `section`'),
    unknownThrew: unknownErr !== null && unknownErr.includes('unknown key(s) extra'),
  })
  emit(cid, 2, 'projection_fold', {
    key: planProjectionDefinition.key,
    stateVersion: planProjectionDefinition.stateVersion,
    nbspOffWanted: sNbsp.running?.wanted ?? null,
    v1,
    v2,
    s4,
    v4,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_controller_between_and_open_turn'
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  await ctx.plugin(SystemPrompt, { personaPrefix: '' })
  await ctx.plugin(ToolRuntime)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(AgentRegistry)
  await ctx.plugin(CommandRegistry)
  await ctx.plugin(UserQuestionService)
  await ctx.plugin(PlanModeController, { section: 'PLAN_GUIDE' })

  const session = ctx.sessions.create(SessionId('pm-2'))
  const injected: string[] = []
  const agent = {
    id: session.id,
    session,
    status: 'idle',
    ctx,
    inject(msg: { content: Array<{ text?: string }> }) { injected.push(msg.content[0]?.text ?? '') },
    steer() {},
  } as unknown as Agent
  await ctx.agents.register(agent)

  const initial = ctx.planMode.get(agent)
  const rOn = ctx.planMode.set(agent, true)
  const rNoop = ctx.planMode.set(agent, true)
  const afterOn = ctx.planMode.get(agent)

  session.append('turn/start', { turn: 1 })
  const rQueued = ctx.planMode.set(agent, false)
  const whileQueued = ctx.planMode.get(agent)
  const rCancelled = ctx.planMode.set(agent, true)
  const afterCancel = ctx.planMode.get(agent)
  session.append('turn/end', { turn: 1, reason: { kind: 'completed' } })

  const rOff = ctx.planMode.set(agent, false)
  const projView = ctx.sessionProjections.snapshot(session).values.plan

  emit(cid, 1, 'between_turn_transitions', {
    initial,
    rOn,
    rNoop,
    afterOn,
  })
  emit(cid, 2, 'open_turn_and_off', {
    rQueued,
    whileQueued,
    rCancelled,
    afterCancel,
    rOff,
    projView,
    injectedCount: injected.length,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_plan_command_handlers'
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  await ctx.plugin(SystemPrompt, { personaPrefix: '' })
  await ctx.plugin(ToolRuntime)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(AgentRegistry)
  await ctx.plugin(CommandRegistry)
  await ctx.plugin(UserQuestionService)
  await ctx.plugin(PlanModeController, { section: 'PLAN_GUIDE' })

  const session = ctx.sessions.create(SessionId('pm-3'))
  const steered: string[] = []
  const agent = {
    id: session.id,
    session,
    status: 'idle',
    ctx,
    inject() {},
    steer(msg: { content: Array<{ text?: string }> }) { steered.push(msg.content[0]?.text ?? '') },
  } as unknown as Agent
  await ctx.agents.register(agent)

  ctx.provide('attachments', {
    imageLimits: {
      maxImageBytes: 1024,
      maxImagesPerMessage: 4,
      maxMessageImageBytes: 1024,
      maxImagePixels: 1_000_000,
      mediaTypes: ['image/png'],
    },
    validateImage: () => Promise.resolve(),
    saveImages: () => Promise.resolve([{
      attachmentId: 'att-1',
      mediaType: 'image/png',
      sizeBytes: 3,
      width: 1,
      height: 1,
      name: 'diagram.png',
    }]),
    saveImage: () => Promise.resolve({
      attachmentId: 'att-1',
      mediaType: 'image/png',
      sizeBytes: 3,
      width: 1,
      height: 1,
      name: 'diagram.png',
    }),
  } as never)

  const cmd = ctx.commands.list(agent).find(c => c.name === 'plan')!
  const offAtt = (await ctx.commands.execute(agent, '/plan off', [{ type: 'image', mediaType: 'image/png', data: 'AAAA', name: 'diagram.png' }] as never, SIGNAL))?.result
  const offIdle = (await ctx.commands.execute(agent, '/plan off', [], SIGNAL))?.result
  const onMsg = (await ctx.commands.execute(agent, '/plan design auth', [], SIGNAL))?.result
  const offNow = (await ctx.commands.execute(agent, '/plan off', [], SIGNAL))?.result

  emit(cid, 1, 'command_metadata_and_errors', {
    definitionId: cmd.definitionId,
    name: cmd.name,
    description: cmd.description,
    offAtt,
    offIdle,
  })
  emit(cid, 2, 'command_on_off', {
    onMsg,
    offNow,
    steered,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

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
