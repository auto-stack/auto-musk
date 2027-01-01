// Type-only verification probe for PLAN-263 (`@deepseek-ai/dsh-web-deepseek-api`).
import {
  name,
  inject,
  Config,
  apply,
  DEEPSEEK_FETCH_API_PROVIDER_ID,
  DEEPSEEK_SEARCH_API_PROVIDER_ID,
  DEEPSEEK_WEB_API_BASE_URL,
  DEEPSEEK_DEFAULT_COUNT,
  DEEPSEEK_SEARCH_REQUESTS_PER_SECOND,
  DeepSeekFetchApiProvider,
  DeepSeekSearchApiProvider,
  mapSearchResponse,
  type Config as WebDeepSeekApiConfig,
  type DeepSeekFetchApiOptions,
  type DeepSeekSearchApiOptions,
} from './rc/packages/web/web-deepseek-api/src/index.ts'

export type CheckWebDeepSeekApiTypes = [
  WebDeepSeekApiConfig,
  DeepSeekFetchApiOptions,
  DeepSeekSearchApiOptions,
]
export {
  name,
  inject,
  Config,
  apply,
  DEEPSEEK_FETCH_API_PROVIDER_ID,
  DEEPSEEK_SEARCH_API_PROVIDER_ID,
  DEEPSEEK_WEB_API_BASE_URL,
  DEEPSEEK_DEFAULT_COUNT,
  DEEPSEEK_SEARCH_REQUESTS_PER_SECOND,
  DeepSeekFetchApiProvider,
  DeepSeekSearchApiProvider,
  mapSearchResponse,
}
