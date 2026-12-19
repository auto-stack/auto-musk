import type {
  ApiKeyCheck,
  ApiKeyRejection,
  AppIdentity,
  AlwaysRetryPolicyConfig,
  BackoffConfig,
  BuiltinLlmFailureCode,
  ContentBlock,
  ContentBlockType,
  FinishReason,
  GenerateOptions,
  LlmAttemptId,
  LlmCallConfig,
  LlmCallControls,
  LlmFailure,
  LlmModelInfo,
  LlmResolvedModelInfo,
  MessageId,
  NormalRetryPolicyConfig,
  ProviderRequestId,
  ReasoningEffortId,
  ResolvedAlwaysRetryPolicy,
  ResolvedNormalRetryPolicy,
  ResolvedRetryBackoff,
  ResolvedRetryPolicy,
  RetryPolicyConfig,
  StreamChunk,
  TokenUsage,
  ToolCallId,
} from '@deepseek-ai/dsh-llm'
import {
  APP_IDENTITY,
  attributionHeaders,
  errorChain,
  isContextWindowExceededError,
  isHarnessError,
  isQuotaExceededError,
  LLM_FAILURE_CODES,
  normalizeApiKey,
  resolveRetryPolicy,
  RETRY_CODE_CHOICES,
  RetryPolicySchema,
  userAgent,
} from '@deepseek-ai/dsh-llm'

const check: ApiKeyCheck = normalizeApiKey('sk-test')
const rejection: ApiKeyRejection | undefined = check.ok ? undefined : check.reason
const id: AppIdentity = APP_IDENTITY
const ua: string = userAgent(id)
const hdrs: Record<string, string> = attributionHeaders(id)
const code: BuiltinLlmFailureCode = 'RATE_LIMIT'
const choices: readonly BuiltinLlmFailureCode[] = RETRY_CODE_CHOICES
const failureCount: number = Object.keys(LLM_FAILURE_CODES).length
const ctxHit: boolean = isContextWindowExceededError('x')
const quotaHit: boolean = isQuotaExceededError('x')
const chain: string = errorChain(new Error('x'))
const isHe: boolean = isHarnessError(new Error('x'))
const backoff: BackoffConfig = { initialDelayMs: 100 }
const normalCfg: NormalRetryPolicyConfig = { mode: 'normal', backoff }
const alwaysCfg: AlwaysRetryPolicyConfig = { mode: 'always', backoff }
const cfg: RetryPolicyConfig = normalCfg
const parsed: RetryPolicyConfig = RetryPolicySchema(alwaysCfg)
const resolved: ResolvedRetryPolicy = resolveRetryPolicy(cfg, 'p')
const _normalOut: ResolvedNormalRetryPolicy | undefined = resolved.mode === 'normal' ? resolved : undefined
const _alwaysOut: ResolvedAlwaysRetryPolicy | undefined = resolved.mode === 'always' ? resolved : undefined
const _rb: ResolvedRetryBackoff = resolved

type _Assert<T> = T
export type _TypeChecks = [
  _Assert<MessageId>,
  _Assert<ToolCallId>,
  _Assert<ProviderRequestId>,
  _Assert<LlmAttemptId>,
  _Assert<ReasoningEffortId>,
  _Assert<LlmFailure>,
  _Assert<ContentBlock>,
  _Assert<ContentBlockType>,
  _Assert<FinishReason>,
  _Assert<TokenUsage>,
  _Assert<LlmModelInfo>,
  _Assert<LlmResolvedModelInfo>,
  _Assert<StreamChunk>,
  _Assert<GenerateOptions>,
  _Assert<LlmCallControls>,
  _Assert<LlmCallConfig>,
]

void [rejection, ua, hdrs, code, choices, failureCount, ctxHit, quotaHit, chain, isHe, parsed, _normalOut, _alwaysOut, _rb]
