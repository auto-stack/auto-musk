import type {
  AssembleContext,
  AssembledContext,
  AssembledSection,
  Config,
  PromptAssembly,
  PromptContext,
  PromptContextOrderName,
  PromptPresentation,
  PromptSection,
  PromptSectionOrderName,
  SystemPrompt,
  ToolProviderResult,
} from './rc/packages/core/system-prompt/src/index.ts'
import {
  joinContextSections,
  PERSONA_PREFIX_SECTION,
  PERSONA_SUFFIX_SECTION,
  renderContextSections,
  renderContextSnapshot,
  renderPrompt,
  TOOL_ORDER_REST,
} from './rc/packages/core/system-prompt/src/index.ts'

export type CheckSystemPromptExports = {
  ctx: AssembleContext
  sec: PromptSection
  pctx: PromptContext
  asec: AssembledSection
  actx: AssembledContext
  tp: ToolProviderResult
  pres: PromptPresentation
  asm: PromptAssembly
  secName: PromptSectionOrderName
  ctxName: PromptContextOrderName
  cfg: Config
  svc: SystemPrompt
}

export const _c1: string = PERSONA_PREFIX_SECTION
export const _c2: string = PERSONA_SUFFIX_SECTION
export const _c3: string = TOOL_ORDER_REST
export const _f1: typeof renderPrompt = renderPrompt
export const _f2: typeof renderContextSnapshot = renderContextSnapshot
export const _f3: typeof joinContextSections = joinContextSections
export const _f4: typeof renderContextSections = renderContextSections
