// Type probe for PLAN-193 (`@deepseek-ai/dsh-tool-fs` Slice 3/4).
import type {
  PatchExecutionReport,
  PatchExecutionRequest,
  PatchFailure,
  PatchOperationOutcome,
  PatchOperationRecord,
  PatchRefusal,
} from './rc/packages/fs/tool-fs/src/patch/index.ts'
import type { PatchToolValue } from './rc/packages/fs/tool-fs/src/apply-patch-output.ts'

export type _Check = [
  PatchExecutionReport,
  PatchExecutionRequest,
  PatchFailure,
  PatchOperationOutcome,
  PatchOperationRecord,
  PatchRefusal,
  PatchToolValue,
]
