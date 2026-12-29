// Static type probe for PLAN-171 (`@deepseek-ai/dsh-tool-fs-search` core slice).
import type {} from '@deepseek-ai/dsh-working-directory'
import type { Context } from '@deepseek-ai/cordis'
import type { ToolDefinition, ToolExecution, ToolExecutionResult, PostToolDecision } from '@deepseek-ai/dsh-tools'
import { acceptedDirectCallValue } from './rc/packages/fs/tool-fs-search/src/direct-call.ts'
import {
  RAW_OUTPUT_MAX_BYTES,
  SEARCH_GRACE_MS,
  SEARCH_META_MAX_BYTES,
  SEARCH_STDERR_MAX_BYTES,
  SEARCH_TIMEOUT_MS,
  SearchError,
  previewLine,
  retainGlobPaths,
  retainGrepMatches,
  runRipgrep,
  toWorkdirRelative,
  trySaveFormattedResult,
} from './rc/packages/fs/tool-fs-search/src/search-core.ts'
import {
  globSearchMeta,
  grepSearchMeta,
  groupMatchesByFile,
  searchViewFromMeta,
} from './rc/packages/fs/tool-fs-search/src/presentation.ts'

export function checkTypes(
  ctx: Context,
  tool: ToolDefinition,
  exec: ToolExecution,
  res: ToolExecutionResult,
  dec: PostToolDecision,
) {
  const dc = acceptedDirectCallValue(ctx, tool, exec, res, dec)
  const err = new SearchError('msg', 'SEARCH_FAILED')
  const rel = toWorkdirRelative('C:\\ws\\a.ts', 'C:\\ws')
  const pv = previewLine('abc', 10)
  const rg = retainGrepMatches([], 10, 100)
  const rgl = retainGlobPaths([], 10)
  const gm = grepSearchMeta(rg, SEARCH_META_MAX_BYTES)
  const glm = globSearchMeta(rgl, SEARCH_META_MAX_BYTES)
  const view = searchViewFromMeta(gm)
  const grouped = groupMatchesByFile([])
  return {
    dc, err, rel, pv, rg, rgl, gm, glm, view, grouped,
    runRipgrep, trySaveFormattedResult,
    RAW_OUTPUT_MAX_BYTES, SEARCH_TIMEOUT_MS, SEARCH_STDERR_MAX_BYTES, SEARCH_GRACE_MS,
  }
}
