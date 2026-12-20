import type { Context } from '@deepseek-ai/cordis'
import AgentLoop, {
  CONFIGURED_AGENT_IDENTITIES_KEY,
  DEFAULT_MAX_PARALLEL_TOOL_CALLS,
  type Config,
  type ConfiguredAgentIdentities,
  type LauncherAgentIdentity,
} from '@deepseek-ai/dsh-agent-loop'
import type { AgentFactory, CreateAgentOptions, ResumeAgentOptions } from '@deepseek-ai/dsh-agent'

const _key: string = CONFIGURED_AGENT_IDENTITIES_KEY
const _maxPar: number = DEFAULT_MAX_PARALLEL_TOOL_CALLS

export type Check060 = [
  typeof AgentLoop,
  typeof CONFIGURED_AGENT_IDENTITIES_KEY,
  typeof DEFAULT_MAX_PARALLEL_TOOL_CALLS,
  Config,
  ConfiguredAgentIdentities,
  LauncherAgentIdentity,
]

export async function checkFactory(
  ctx: Context,
  config: Config,
  createOpts: CreateAgentOptions,
  resumeOpts: ResumeAgentOptions,
): Promise<void> {
  const svc: AgentFactory = new AgentLoop(ctx, config)
  const _h1 = await svc.createAgent(ctx, createOpts)
  const _h2 = await svc.resume(ctx, resumeOpts)
  void _key
  void _maxPar
  void _h1
  void _h2
}
