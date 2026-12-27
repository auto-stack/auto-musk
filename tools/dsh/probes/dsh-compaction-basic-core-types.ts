import type { Context } from './rc/vendor/cordis/src/index.ts'
import type { Agent } from './rc/packages/core/agent/src/index.ts'
import type {
  BasicCompactionConfig,
  ResolvedCompactSpec,
  ResolvedConfig,
  ResolvedTargetPolicy,
} from './rc/packages/compaction/compaction-basic/src/types.ts'
import {
  resolveCompactSpec,
  resolveConfig,
  resolveTargetPolicy,
  TargetPressureConfigError,
} from './rc/packages/compaction/compaction-basic/src/config.ts'
import {
  frameSummary,
  type SummarizationInput,
  summarizeWithLlm,
  type SummaryResult,
} from './rc/packages/compaction/compaction-basic/src/summarizer.ts'

export const _err = TargetPressureConfigError
export const _rc: (cfg?: BasicCompactionConfig) => ResolvedConfig = resolveConfig
export const _rtp: (cfg: ResolvedConfig, target: { provider: string; model: string }) => ResolvedTargetPolicy = resolveTargetPolicy
export const _rcs: (policy: ResolvedTargetPolicy, cw: number, rct: number) => ResolvedCompactSpec = resolveCompactSpec
export const _fs = frameSummary
export const _swl: (ctx: Context, cfg: { summarizationProvider: string; summarizationModel: string; maxTokens: number }, input: SummarizationInput, agent: Agent, signal?: AbortSignal) => Promise<SummaryResult> = summarizeWithLlm
