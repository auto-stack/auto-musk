import {
  deriveTurnTokenUsage,
  type ContextBreakdownProjection,
  type ContextPressureProjection,
  type TokenUsageProjection,
  type TurnTokenUsage,
  type TurnTokenUsageRoute,
} from '@deepseek-ai/dsh-token-meter/client'
import {
  ROLE_OVERHEAD,
  estimateContent,
  estimateMessage,
  estimateStructuralBlock,
  estimateSystemMessage,
  estimateToolsTokens,
} from '@deepseek-ai/dsh-token-meter/estimate'

const r: number = ROLE_OVERHEAD
const route: TurnTokenUsageRoute = { provider: 'deepseek', model: 'chat' }
const turn: TurnTokenUsage = { uncachedInputTokens: 1, outputTokens: 2, totalTokens: 3, routes: [route] }
const usageProj: TokenUsageProjection = { uncachedInputTokens: 1, outputTokens: 2, cacheReadTokens: 0, cacheWriteTokens: 0 }
const pressureProj: ContextPressureProjection = { pressureTokens: 10, projectedTokens: 12, contextWindow: 100 }
const breakdownProj: ContextBreakdownProjection = { systemTokens: 4, toolsTokens: 8, messageTokens: 16 }
const d: TurnTokenUsage | undefined = deriveTurnTokenUsage([])
const e1: number = estimateContent([])
const e2: number = estimateStructuralBlock({ type: 'text', text: 'a' })
const sysMsg = { role: 'system' as const, id: 's1' as never, source: { kind: 'system-prompt' as const }, content: [] }
const e3: number = estimateSystemMessage(sysMsg)
const e4: number = estimateMessage(sysMsg)
const e5: number = estimateToolsTokens(undefined)
void r; void turn; void usageProj; void pressureProj; void breakdownProj; void d; void e1; void e2; void e3; void e4; void e5

// @ts-expect-error uncachedInputTokens must be number
const badUsage: TokenUsageProjection = { uncachedInputTokens: '1', outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }
void badUsage
// @ts-expect-error provider must be string
const badRoute: TurnTokenUsageRoute = { provider: 42, model: 'm' }
void badRoute
// @ts-expect-error systemTokens must be number
const badBreakdown: ContextBreakdownProjection = { systemTokens: false, toolsTokens: 0, messageTokens: 0 }
void badBreakdown
