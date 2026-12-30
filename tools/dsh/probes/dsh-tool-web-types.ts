// Type probe for PLAN-190 (`@deepseek-ai/dsh-tool-web` Slice 2/2).
import {
  Config,
  DEFAULT_FETCH_MAX_OUTPUT_CHARS,
  DEFAULT_WEB_TOOL_TIMEOUT_MS,
  WEB_SEARCH_MAX_QUERIES,
  WEB_SEARCH_MAX_RESULTS,
  apply,
  applyWebSearchTool,
  formatSearchOutput,
  inject,
  name,
  presentSearchCall,
  presentSearchResult,
  searchMetaFromResult,
  searchMetaFromValue,
} from './rc/packages/web/tool-web/src/index.ts'
import type { WebSearchMeta } from './rc/packages/web/tool-web/src/index.ts'

export type _Check = [
  typeof name,
  typeof inject,
  typeof Config,
  typeof DEFAULT_WEB_TOOL_TIMEOUT_MS,
  typeof DEFAULT_FETCH_MAX_OUTPUT_CHARS,
  typeof WEB_SEARCH_MAX_QUERIES,
  typeof WEB_SEARCH_MAX_RESULTS,
  typeof apply,
  typeof applyWebSearchTool,
  typeof formatSearchOutput,
  typeof presentSearchCall,
  typeof presentSearchResult,
  typeof searchMetaFromValue,
  typeof searchMetaFromResult,
  WebSearchMeta,
]
