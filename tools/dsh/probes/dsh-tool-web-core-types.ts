// Type probe for PLAN-189 (`@deepseek-ai/dsh-tool-web` Slice 1/2).
import { EXTERNAL_WEB_CONTENT_NOTICE } from './rc/packages/web/tool-web/src/trust.ts'
import {
  applyWebFetchTool,
  fetchMetaFromResult,
  fetchMetaFromValue,
  formatFetchOutput,
  parseFetchArgs,
  presentFetchCall,
  presentFetchResult,
} from './rc/packages/web/tool-web/src/fetch.ts'
import type { WebFetchMeta } from './rc/packages/web/tool-web/src/fetch.ts'

export type _Check = [
  typeof EXTERNAL_WEB_CONTENT_NOTICE,
  typeof parseFetchArgs,
  typeof formatFetchOutput,
  typeof presentFetchCall,
  typeof fetchMetaFromValue,
  typeof fetchMetaFromResult,
  typeof presentFetchResult,
  typeof applyWebFetchTool,
  WebFetchMeta,
]
