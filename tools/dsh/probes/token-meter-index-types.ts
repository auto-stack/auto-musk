import TokenMeter from '@deepseek-ai/dsh-token-meter'
import type {
  TokenMeasurement,
  TokenMeasurementBaseline,
  TokenMeterConfig,
  TokenSurfaceNode,
} from '@deepseek-ai/dsh-token-meter'
import type {
  ContextBreakdownProjection,
  ContextPressureProjection,
  TokenUsageProjection,
} from '@deepseek-ai/dsh-token-meter/client'
import type { Context } from '@deepseek-ai/cordis'
import type { Message } from '@deepseek-ai/dsh-llm'
import type { Session } from '@deepseek-ai/dsh-session'

const okConfig: TokenMeterConfig = {}
void okConfig

// @ts-expect-error TokenMeterConfig excludes all settings keys
const badConfig: TokenMeterConfig = { contextWindow: 100 }
void badConfig

export function checkMeterTypes(ctx: Context, session: Session, msg: Message) {
  const svc = new TokenMeter(ctx)
  const snap: TokenMeasurement = svc.measure(session)
  const baseline: TokenMeasurementBaseline = snap.baseline
  const nodes: readonly TokenSurfaceNode[] = snap.nodes
  const est: number = svc.estimateMessage(msg)
  const cp = svc.contextPressure(session)
  const tu: TokenUsageProjection = {
    uncachedInputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
  }
  const cb: ContextBreakdownProjection = {
    systemTokens: 0,
    toolsTokens: 0,
    messageTokens: 0,
  }
  const cpv: ContextPressureProjection = cp

  // @ts-expect-error TokenMeasurement is deeply readonly
  snap.totalTokens = 1

  // @ts-expect-error ContextPressureProjection.pressureTokens must be a number when present
  const badCp: ContextPressureProjection = { pressureTokens: 'nope' }

  return { baseline, nodes, est, tu, cb, cpv, badCp }
}
