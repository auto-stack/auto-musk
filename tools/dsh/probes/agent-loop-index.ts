import { Context } from '@deepseek-ai/cordis'
import AgentRegistry, { type Agent } from '@deepseek-ai/dsh-agent'
import AgentLoop, {
  CONFIGURED_AGENT_IDENTITIES_KEY,
  DEFAULT_MAX_PARALLEL_TOOL_CALLS,
  type ConfiguredAgentIdentities,
} from '@deepseek-ai/dsh-agent-loop'
import LlmRuntime, { createUserMessage, LlmAdapter, LlmError, type StreamChunk } from '@deepseek-ai/dsh-llm'
import SessionStore, { SessionId } from '@deepseek-ai/dsh-session'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import { ReactLoopAgent } from './rc/packages/core/agent-loop/src/agent.ts'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

function captureMsg(fn: () => unknown): string {
  try {
    fn()
    return 'DID_NOT_THROW'
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

async function captureAsyncMsg(p: Promise<unknown>): Promise<string> {
  try {
    await p
    return 'DID_NOT_THROW'
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

function textUser(text: string) {
  return createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'user' } })
}

function streamOf(chunks: StreamChunk[]): AsyncIterable<StreamChunk> {
  return {
    async *[Symbol.asyncIterator]() {
      for (const ch of chunks) yield ch
    },
  }
}

class ProbeMockAdapter extends LlmAdapter {
  private callIdx = 0
  private readonly responses: Array<() => AsyncIterable<StreamChunk>>

  constructor(responses: Array<() => AsyncIterable<StreamChunk>>) {
    super()
    this.responses = responses
  }

  override stream(): AsyncIterable<StreamChunk> {
    const fn = this.responses[Math.min(this.callIdx++, this.responses.length - 1)]!
    return fn()
  }
}

async function mountBase(ctx: Context, responses: Array<() => AsyncIterable<StreamChunk>>, opts?: {
  identities?: ConfiguredAgentIdentities
  agents?: Array<Record<string, unknown>>
}) {
  if (opts?.identities !== undefined) {
    ctx.provide(CONFIGURED_AGENT_IDENTITIES_KEY, opts.identities)
  }
  await ctx.plugin(SessionStore)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(AgentRegistry)
  await ctx.plugin(LlmRuntime)
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolRuntime)
  ctx.llm.registerAdapter(['mock'], new ProbeMockAdapter(responses))
  ctx.tools.setExecutor({
    describe: () => ({ schemas: [], knownNames: [] }),
    execute: async (input) => {
      const results = []
      for (const call of input.calls) {
        results.push({
          callId: call.id,
          result: {
            content: [{ type: 'text' as const, text: `out:${call.name}` }],
            isError: false,
            value: `val:${call.name}`,
          },
        })
      }
      return { results, additionalContexts: [], concluded: false }
    },
  })
  await ctx.plugin(AgentLoop, { agents: (opts?.agents ?? []) as never })
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_config_identities_validation_and_options'
  const ctx = new Context()
  await mountBase(ctx, [])
  const loop = ctx.agentLoop
  const exclErr = captureMsg(() => new AgentLoop(new Context(), {
    maxParallelToolCalls: loop.config.maxParallelToolCalls,
    agents: [{ id: 'a1', sessionId: SessionId('s1'), resumeSessionId: SessionId('s2') }],
  }))
  const dupErr = captureMsg(() => new AgentLoop(new Context(), {
    maxParallelToolCalls: loop.config.maxParallelToolCalls,
    agents: [
      { id: 'a1', sessionId: SessionId('dup-s') },
      { id: 'a2', sessionId: SessionId('dup-s') },
    ],
  }))
  trace(c, 1, 'config_constants_and_validation', {
    defaultMaxPar: DEFAULT_MAX_PARALLEL_TOOL_CALLS,
    identKey: CONFIGURED_AGENT_IDENTITIES_KEY,
    exclMsg: exclErr,
    dupMsg: dupErr,
  })

  const badZero = await captureAsyncMsg(loop.createAgent(ctx, {
    sessionId: SessionId('bad-mt-0'),
    agentOptions: { provider: 'mock', model: 'm1', maxTokens: 0 },
  }))
  const badFloat = await captureAsyncMsg(loop.createAgent(ctx, {
    sessionId: SessionId('bad-mt-f'),
    agentOptions: { provider: 'mock', model: 'm1', maxTokens: 1.5 },
  }))
  const ctx2 = new Context()
  await mountBase(ctx2, [], {
    identities: { alpha: { id: SessionId('launcher-alpha'), resume: false } },
    agents: [{ id: 'alpha', provider: 'mock', model: 'm1', sessionId: SessionId('ignored-id') }],
  })
  await new Promise(r => setImmediate(r))
  const launcherAgent = ctx2.agents.get(SessionId('launcher-alpha'))
  trace(c, 2, 'options_guard_and_launcher_identities', {
    badZeroMsg: badZero,
    badFloatMsg: badFloat,
    launcherExists: launcherAgent !== undefined,
    ignoredAbsent: ctx2.agents.get(SessionId('ignored-id')) === undefined,
  })
  await ctx2.fiber.dispose()
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_loop_turns_tools_headers_and_prompts'
  const ctx = new Context()
  const responses: Array<() => AsyncIterable<StreamChunk>> = [
    () => streamOf([
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'text-delta', index: 0, text: 'hello' },
      { type: 'block-end', index: 0, block: { type: 'text', text: 'hello' } },
      { type: 'usage', usage: { inputTokens: 4, outputTokens: 2 } },
      { type: 'finish', reason: { kind: 'stop' } },
    ]),
  ]
  await mountBase(ctx, responses)
  const statuses: string[] = []
  const frames: string[] = []
  ctx.on('agent/status', ({ status }) => { statuses.push(status) })
  ctx.on('agent/assistant-stream', ({ frame }) => { frames.push(frame.type) })

  const handle = await ctx.agentLoop.createAgent(ctx, {
    sessionId: SessionId('loop-c2'),
    agentOptions: { provider: 'mock', model: 'm1', maxTokens: 64 },
  })
  const { agent } = handle
  const isReact = agent instanceof ReactLoopAgent
  agent.followup(textUser('hi'))
  await agent.whenIdle()
  const evTypes = agent.session.snapshotEvents().map(e => e.type)
  trace(c, 1, 'single_turn_stream_and_headers', {
    isReact,
    statuses,
    frameTypes: frames,
    evTypes,
    finalStatus: agent.status,
  })

  // Sticky max-tokens check
  const ctx2 = new Context()
  await mountBase(ctx2, [
    () => streamOf([
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'text-delta', index: 0, text: 'trunc' },
      { type: 'block-end', index: 0, block: { type: 'text', text: 'trunc' } },
      { type: 'finish', reason: { kind: 'max-tokens' } },
    ]),
    () => streamOf([
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'text-delta', index: 0, text: 'done' },
      { type: 'block-end', index: 0, block: { type: 'text', text: 'done' } },
      { type: 'finish', reason: { kind: 'stop' } },
    ]),
  ])
  const h2 = await ctx2.agentLoop.createAgent(ctx2, {
    sessionId: SessionId('loop-sticky'),
    agentOptions: { provider: 'mock', model: 'm1' },
    setup: (actx, ag) => {
      let sent = false
      actx.on('agent/turn-stopping', () => {
        if (!sent) {
          sent = true
          ag.inject(textUser('more'))
        }
      })
    },
  })
  h2.agent.followup(textUser('go'))
  await h2.agent.whenIdle()
  const turnEnd = h2.agent.session.snapshotEvents().findLast(e => e.type === 'turn/end')
  trace(c, 2, 'sticky_max_tokens_turn_outcome', {
    reasonKind: turnEnd?.type === 'turn/end' ? turnEnd.data.reason.kind : null,
  })
  await h2.dispose()
  await handle.dispose()
  await ctx2.fiber.dispose()
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_interception_retry_errors_and_cancellation'
  const ctx = new Context()
  await mountBase(ctx, [
    () => streamOf([
      { type: 'finish', reason: { kind: 'error', failure: { message: 'temp', code: 'RATE_LIMIT', retryable: true } } },
    ]),
    () => streamOf([
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'text-delta', index: 0, text: 'recovered' },
      { type: 'block-end', index: 0, block: { type: 'text', text: 'recovered' } },
      { type: 'finish', reason: { kind: 'stop' } },
    ]),
  ])
  let retried = false
  const h = await ctx.agentLoop.createAgent(ctx, {
    sessionId: SessionId('loop-retry'),
    agentOptions: { provider: 'mock', model: 'm1' },
    setup: (actx) => {
      actx.on('agent/request-error', async (_p, next) => {
        if (!retried) {
          retried = true
          return { kind: 'retry' }
        }
        return next()
      })
    },
  })
  h.agent.followup(textUser('try'))
  await h.agent.whenIdle()
  const evTypes = h.agent.session.snapshotEvents().map(e => e.type)
  trace(c, 1, 'request_error_retry_and_recover', {
    retried,
    hasAttempt: evTypes.includes('assistant/attempt'),
    hasMessage: evTypes.includes('assistant/message'),
    turnEndKind: h.agent.session.snapshotEvents().findLast(e => e.type === 'turn/end')?.data.reason.kind ?? null,
  })

  // Guard immutable provider/model across agent/request waterfall
  const ctx2 = new Context()
  await mountBase(ctx2, [])
  const errors: string[] = []
  ctx2.on('agent/error', ({ error }) => {
    errors.push(error instanceof Error ? error.message : String(error))
  })
  const h2 = await ctx2.agentLoop.createAgent(ctx2, {
    sessionId: SessionId('loop-immutable'),
    agentOptions: { provider: 'mock', model: 'm1' },
    setup: (actx) => {
      actx.on('agent/request', async (_p, next) => {
        const cfg = await next()
        return { ...cfg, model: 'evil-model' }
      })
    },
  })
  h2.agent.followup(textUser('bad'))
  await h2.agent.whenIdle()
  const te2 = h2.agent.session.snapshotEvents().findLast(e => e.type === 'turn/end')
  trace(c, 2, 'immutable_model_guard_and_error', {
    errCount: errors.length,
    errHasEvil: errors[0]?.includes('evil-model') ?? false,
    reasonKind: te2?.type === 'turn/end' ? te2.data.reason.kind : null,
    reasonCode: te2?.type === 'turn/end' && te2.data.reason.kind === 'error' ? te2.data.reason.error.code : null,
  })
  await h2.dispose()
  await h.dispose()
  await ctx2.fiber.dispose()
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_factory_lifecycle_persistence_resume_and_teardown'
  const ctx = new Context()
  await mountBase(ctx, [])
  const noPersErr = await captureAsyncMsg(ctx.agentLoop.resume(ctx, { resumeSessionId: SessionId('missing') }))
  const h = await ctx.agentLoop.createAgent(ctx, {
    sessionId: SessionId('life-1'),
    agentOptions: { provider: 'mock', model: 'm1' },
  })
  let relMaint!: () => void
  const m1 = h.agent.runMaintenance(() => new Promise<void>((r) => { relMaint = r }))
  const busyErr = captureMsg(() => {
    void h.agent.runMaintenance(async () => {})
  })
  relMaint()
  await m1
  await h.agent.whenIdle()
  await h.dispose()
  trace(c, 1, 'resume_without_persistence_and_maintenance', {
    noPersHasHint: noPersErr.includes('session persistence is not configured'),
    busyHasActive: busyErr.includes('already has active work'),
    droppedAfterDispose: ctx.agents.get(SessionId('life-1')) === undefined,
  })

  // Dispose factory while agent active -> clean teardown
  const h2 = await ctx.agentLoop.createAgent(ctx, {
    sessionId: SessionId('life-2'),
    agentOptions: { provider: 'mock', model: 'm1' },
  })
  const agentsSvc = ctx.agents
  const presentBefore = agentsSvc.get(SessionId('life-2')) !== undefined
  await ctx.fiber.dispose()
  trace(c, 2, 'factory_dispose_cleans_live_agents', {
    presentBefore,
    droppedAfterFactoryDispose: agentsSvc.get(SessionId('life-2')) === undefined,
    agentId: h2.agent.id,
  })
  void (LlmError as unknown)
  void ({} as Agent)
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
