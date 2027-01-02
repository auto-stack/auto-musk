import type { Context } from '@deepseek-ai/cordis'
import { apply, Config, inject, name } from './rc/packages/workflow/tool-workflow/src/index.ts'
import { createWorkflowRecordMirror, type WorkflowRecordMirror } from './rc/packages/workflow/tool-workflow/src/record.ts'
import type {
  ToolWorkflowAgentEndData,
  ToolWorkflowAgentStartData,
  ToolWorkflowRunEndData,
  ToolWorkflowRunStartData,
} from './rc/packages/workflow/tool-workflow/src/types.ts'

export const _name: string = name
export const _inject: readonly string[] = inject
export const _cfg = Config
export const _apply: (ctx: Context, config: Config) => void = apply
export const _mirror: (ctx: Context) => WorkflowRecordMirror = createWorkflowRecordMirror
export type _Events = [
  ToolWorkflowRunStartData,
  ToolWorkflowAgentStartData,
  ToolWorkflowAgentEndData,
  ToolWorkflowRunEndData,
]
