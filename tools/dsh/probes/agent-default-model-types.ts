import type { Context } from '@deepseek-ai/cordis'
import DefaultModel, { AgentDefaultModelConfig, type Config } from '@deepseek-ai/dsh-agent-default-model'
import { ReasoningEffortId } from '@deepseek-ai/dsh-llm'

const _cls: typeof AgentDefaultModelConfig = DefaultModel
const _cfgType: Config | undefined = undefined

async function _check(ctx: Context): Promise<void> {
  const svc = ctx.agentDefaultModel
  const sel = svc.currentSelection()
  await svc.saveSelection({ provider: sel.provider, model: sel.model, reasoningEffort: ReasoningEffortId('high') })
}

void [_cls, _cfgType, _check]
