// Type-level probe for PLAN-157 (`@deepseek-ai/dsh-session-title-llm`).
import {
  SESSION_TITLE_TIMEOUT_CODE,
  SessionTitleLlmConfigFields,
  SessionTitleLlmConfigSchema,
  executeSessionTitleLlm,
  resolveSessionTitleLlmConfig,
} from '@deepseek-ai/dsh-session-title-llm'

const _code: string = SESSION_TITLE_TIMEOUT_CODE
type _Check = [
  typeof SessionTitleLlmConfigFields,
  typeof SessionTitleLlmConfigSchema,
  typeof resolveSessionTitleLlmConfig,
  typeof executeSessionTitleLlm,
]
void _code
export type { _Check }
