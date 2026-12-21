import type {
  SessionActivity,
  SessionActivityItem,
  Workspace,
  WorkspaceDomainState,
  WorkspaceRecord,
} from '@deepseek-ai/dsh-workspace'
import type { WorkspaceId as WorkspaceIdType } from '@deepseek-ai/dsh-workspace/types'
import {
  WorkspaceActiveSessionError,
  WorkspaceArchivedSessionPinError,
  WorkspaceId,
  WorkspaceMoveInvalidError,
  WorkspaceOrderInvalidError,
  WorkspaceRegistry,
  WorkspaceUnknownSessionError,
  realpathNormalize,
  workspaceDomainSpec,
  workspaceDomainState,
  workspaceRecord,
} from '@deepseek-ai/dsh-workspace'

const _typeCheck = (
  a: SessionActivity,
  i: SessionActivityItem,
  w: Workspace,
  s: WorkspaceDomainState,
  r: WorkspaceRecord,
  id: WorkspaceIdType,
) => ({ a, i, w, s, r, id })

export const _checkWorkspaceTypes = {
  _typeCheck,
  WorkspaceActiveSessionError,
  WorkspaceArchivedSessionPinError,
  WorkspaceId,
  WorkspaceMoveInvalidError,
  WorkspaceOrderInvalidError,
  WorkspaceRegistry,
  WorkspaceUnknownSessionError,
  realpathNormalize,
  workspaceDomainSpec,
  workspaceDomainState,
  workspaceRecord,
}
