import type {
  BasicCompactionConfig,
  BasicCompactionEngine,
  CompactionPolicyConfig,
  ModelCompactPolicyConfig,
  ResolvedCompactSpec,
  ResolvedConfig,
  ResolvedRetention,
  ResolvedTargetPolicy,
} from '@deepseek-ai/dsh-compaction-basic'

export type CheckEngine = BasicCompactionEngine
export type CheckConfig = BasicCompactionConfig
export type CheckPolicy = CompactionPolicyConfig
export type CheckModelPolicy = ModelCompactPolicyConfig
export type CheckSpec = ResolvedCompactSpec
export type CheckResolved = ResolvedConfig
export type CheckRetention = ResolvedRetention
export type CheckTargetPolicy = ResolvedTargetPolicy
