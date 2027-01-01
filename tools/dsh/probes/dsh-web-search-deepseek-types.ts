// Type-only verification probe for PLAN-262 (`@deepseek-ai/dsh-web-search-deepseek`).
import {
  name,
  inject,
  Config,
  apply,
  WEB_SEARCH_DEEPSEEK_SETTINGS_NAMESPACE,
  DEEPSEEK_PROVIDER_ID,
  DEEPSEEK_DEFAULT_BASE_URL,
  DEEPSEEK_DEFAULT_MODEL,
  DEEPSEEK_DEFAULT_API_VERSION,
  DEEPSEEK_DEFAULT_MAX_TOKENS,
  DEEPSEEK_DEFAULT_MAX_USES,
  DeepSeekSearchProvider,
  type Config as WebSearchDeepSeekConfig,
  type DeepSeekSearchLlmRequest,
  type DeepSeekSearchProviderOptions,
} from './rc/packages/web/web-search-deepseek/src/index.ts'

export type CheckWebSearchDeepSeekTypes = [
  WebSearchDeepSeekConfig,
  DeepSeekSearchLlmRequest,
  DeepSeekSearchProviderOptions,
]
export {
  name,
  inject,
  Config,
  apply,
  WEB_SEARCH_DEEPSEEK_SETTINGS_NAMESPACE,
  DEEPSEEK_PROVIDER_ID,
  DEEPSEEK_DEFAULT_BASE_URL,
  DEEPSEEK_DEFAULT_MODEL,
  DEEPSEEK_DEFAULT_API_VERSION,
  DEEPSEEK_DEFAULT_MAX_TOKENS,
  DEEPSEEK_DEFAULT_MAX_USES,
  DeepSeekSearchProvider,
}
