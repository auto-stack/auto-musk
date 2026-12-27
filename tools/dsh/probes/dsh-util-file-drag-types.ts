// Type-level probe for PLAN-151 (`@deepseek-ai/dsh-util-file-drag`).
import { FILE_DRAG_TOKEN_TYPE, resolveDragFileName } from '@deepseek-ai/dsh-util-file-drag'
import type {
  DesktopFileDrag,
  DesktopFileSource,
  DragFileName,
  FileDragHandle,
  FileDragRequestId,
} from '@deepseek-ai/dsh-util-file-drag'

const _tok: string = FILE_DRAG_TOKEN_TYPE
const _req: DragFileName = { name: 'a.pdf', mediaType: 'application/pdf', outputExtension: '.bin' }
const _out: string = resolveDragFileName(_req)
type _Check = [FileDragHandle, FileDragRequestId, DesktopFileSource, DesktopFileDrag]
void _tok; void _out
export type { _Check }
