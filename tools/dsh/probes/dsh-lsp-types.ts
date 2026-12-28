// Type-check probe for PLAN-162 (`@deepseek-ai/dsh-lsp` type re-exports).
import type {
  LspHover,
  LspLocation,
  LspOperation,
  LspPosition,
  LspProvider,
  LspProviderId,
  LspProviderQuery,
  LspQueryRequest,
  LspQueryResult,
  LspRange,
  LspService,
} from '@deepseek-ai/dsh-lsp'

export type CheckLspTypes = [
  LspProviderId,
  LspOperation,
  LspPosition,
  LspRange,
  LspQueryRequest,
  LspProviderQuery,
  LspLocation,
  LspHover,
  LspQueryResult,
  LspProvider,
  LspService,
]
