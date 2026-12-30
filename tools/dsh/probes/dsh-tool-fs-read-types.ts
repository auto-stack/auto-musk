// Type probe for PLAN-192 (`@deepseek-ai/dsh-tool-fs` Slice 2/4).
import type { ReadWindow, FileReadOutcome, FsReadMeta } from './rc/packages/fs/tool-fs/src/read-render.ts'
import type { ImageReadValue } from './rc/packages/fs/tool-fs/src/read-image.ts'
import type { ReadToolCaps } from './rc/packages/fs/tool-fs/src/read.ts'

export type _Check = [ReadWindow, FileReadOutcome, FsReadMeta, ImageReadValue, ReadToolCaps]
