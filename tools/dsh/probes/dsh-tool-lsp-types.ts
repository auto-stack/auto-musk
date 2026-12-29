// Static type probe for PLAN-173 (`@deepseek-ai/dsh-tool-lsp`).
import type {} from '@deepseek-ai/dsh-working-directory'
import type { Context } from '@deepseek-ai/cordis'
import type { Config } from './rc/packages/lsp/tool-lsp/src/index.ts'
import {
  DEFAULT_LSP_TOOL_TIMEOUT_MS,
  DEFAULT_MAX_LOCATIONS,
  DEFAULT_MAX_RESULT_CHARS,
  LSP_OPERATIONS,
  LSP_PROMPT_TEXT,
  apply,
  formatHover,
  formatLocations,
  inject,
  name,
  parseLspArgs,
  presentLspCall,
  renderUri,
} from './rc/packages/lsp/tool-lsp/src/index.ts'

export function checkTypes(ctx: Context, cfg: Config) {
  const input = parseLspArgs({ operation: 'hover', file_path: 'a.ts', line: 1, character: 1 })
  const locs = formatLocations([], 'file:///ws', DEFAULT_MAX_LOCATIONS, DEFAULT_MAX_RESULT_CHARS)
  const hov = formatHover(null, DEFAULT_MAX_RESULT_CHARS)
  const uri = renderUri('file:///ws/a.ts', 'file:///ws')
  const card = presentLspCall({ operation: 'hover', file_path: 'a.ts', line: 1, character: 1 })
  return {
    name,
    inject,
    DEFAULT_LSP_TOOL_TIMEOUT_MS,
    LSP_OPERATIONS,
    LSP_PROMPT_TEXT,
    cfg,
    input,
    locs,
    hov,
    uri,
    card,
    apply,
  }
}
