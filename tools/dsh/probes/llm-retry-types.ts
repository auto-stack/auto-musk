import type { Context } from '@deepseek-ai/cordis'
import type { LlmRetryEventData, LlmRetryStartedEventData, RetryId as TypesRetryId } from '@deepseek-ai/dsh-llm-retry/types'
import {
  apply,
  Config,
  inject,
  name,
  RetryId,
  type Config as ConfigType,
  type RetryInternals,
} from '@deepseek-ai/dsh-llm-retry'

const _name: 'llm-retry' = name
const _inject: readonly string[] = inject
const _rid: TypesRetryId = RetryId('r1')
const _cfg: ConfigType = {}
const _internals: RetryInternals = { random: () => 0.5 }
const _schema: unknown = Config
const _apply: (ctx: Context, config?: ConfigType, internals?: RetryInternals) => Promise<void> = apply
const _ev: LlmRetryEventData = {
  retryId: _rid,
  turn: 1,
  step: 1,
  provider: 'mock',
  mode: 'normal',
  policyKey: 'k',
  retry: 1,
  maxRetries: 2,
  delayMs: 0,
  failure: { message: 'temp', code: 'RATE_LIMIT' },
}
const _started: LlmRetryStartedEventData = { retryId: _rid, turn: 1, step: 1, retry: 1 }

void [_name, _inject, _rid, _cfg, _internals, _schema, _apply, _ev, _started]
