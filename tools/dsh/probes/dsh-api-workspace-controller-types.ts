import type { Context } from '@deepseek-ai/cordis'
import WorkspaceController, {
  DirectoryPickerController,
  type Config,
  type WorkspaceBaseline,
  type WorkspaceCreateRequest,
  type WorkspaceCreateValue,
  type WorkspaceDeleteRequest,
  type WorkspaceDeleteValue,
  type WorkspaceFollowFrame,
  type WorkspaceFollowIncrement,
  type WorkspaceInsertBeforeRequest,
  type WorkspaceInsertSessionBeforeRequest,
  type WorkspaceOrderValue,
  type WorkspaceRenameRequest,
  type WorkspaceValue,
  type WorkspaceView,
  type WorkspaceArchiveSessionRequest,
  type WorkspaceArchiveValue,
  type WorkspacePinSessionRequest,
  type WorkspacePinValue,
  type WorkspaceUnarchiveSessionRequest,
  type WorkspaceUnpinSessionRequest,
} from './rc/packages/api/workspace-controller/src/index.ts'
import {
  DEFAULT_WORKSPACE_DIRECTORY,
  workspaceDisplayTitle,
} from './rc/packages/api/workspace-controller/src/default-workspace.ts'
import {
  defaultWorkspaceDirectory,
  validateDocumentsDirectory,
} from './rc/packages/api/workspace-controller/src/default-directory.ts'

export function checkHostTypes(ctx: Context, cfg: Config): void {
  const _dirName: string = DEFAULT_WORKSPACE_DIRECTORY
  const _title: string = workspaceDisplayTitle(_dirName, 'Default')
  const _validated: string = validateDocumentsDirectory('/docs', 'linux')
  const _dirP: Promise<string> = defaultWorkspaceDirectory('/docs', new AbortController().signal)
  const _wc = new WorkspaceController(ctx, cfg)
  const _dp = new DirectoryPickerController(ctx)
  void _title; void _validated; void _dirP; void _wc; void _dp
  type _Checks = [
    WorkspaceView, WorkspaceCreateRequest, WorkspaceCreateValue,
    WorkspaceRenameRequest, WorkspaceValue, WorkspaceDeleteRequest, WorkspaceDeleteValue,
    WorkspaceInsertBeforeRequest, WorkspaceOrderValue, WorkspaceInsertSessionBeforeRequest,
    WorkspaceArchiveSessionRequest, WorkspaceUnarchiveSessionRequest, WorkspaceArchiveValue,
    WorkspacePinSessionRequest, WorkspaceUnpinSessionRequest, WorkspacePinValue,
    WorkspaceBaseline, WorkspaceFollowIncrement, WorkspaceFollowFrame,
  ]
  const _t: _Checks | null = null
  void _t
}
