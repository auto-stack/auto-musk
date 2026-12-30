// Type probe for PLAN-191 (`@deepseek-ai/dsh-tool-fs` Slice 1/4).
import { remediateFsError } from './rc/packages/fs/tool-fs/src/error.ts'
import { IMAGE_INPUT_ERROR_CODES, ImageInputError } from './rc/packages/fs/tool-fs/src/image-error.ts'
import { mutationResult } from './rc/packages/fs/tool-fs/src/mutation-result.ts'
import { sessionResolveOptions } from './rc/packages/fs/tool-fs/src/session-cwd.ts'
import { resolveRegularReadTarget } from './rc/packages/fs/tool-fs/src/read-target.ts'
import { DIFF_CONTEXT, computeHunkDiffs, diffsFromMeta, pathFromMeta, stoppedFromMeta } from './rc/packages/fs/tool-fs/src/diff.ts'
import { FsSandboxController } from './rc/packages/fs/tool-fs/src/sandbox.ts'

export type _Check = [
  typeof remediateFsError,
  typeof IMAGE_INPUT_ERROR_CODES,
  typeof ImageInputError,
  typeof mutationResult,
  typeof sessionResolveOptions,
  typeof resolveRegularReadTarget,
  typeof DIFF_CONTEXT,
  typeof computeHunkDiffs,
  typeof diffsFromMeta,
  typeof pathFromMeta,
  typeof stoppedFromMeta,
  typeof FsSandboxController,
]
