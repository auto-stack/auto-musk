// Note: `client/model.ts` imports the generated `@deepseek-ai/dsh-api-workspace-controller/remote`
// declaration (`lib/typert.remote-client.d.ts`), which is absent in raw RC source trees.
// Mirror PLAN-209 by checking the package wire contract and gateway stream types directly here.
import type {
  RemoteSnapshotStream,
  RemoteStreamCarrierError,
  ClientRemote,
} from './rc/packages/api/gateway/src/client/index.ts'
import type {
  WorkspaceArchiveSessionRequest,
  WorkspaceArchiveValue,
  WorkspaceBaseline,
  WorkspaceCreateRequest,
  WorkspaceCreateValue,
  WorkspaceDeleteValue,
  WorkspaceFollowFrame,
  WorkspaceFollowIncrement,
  WorkspaceId,
  WorkspaceInsertSessionBeforeRequest,
  WorkspaceOrderValue,
  WorkspacePinSessionRequest,
  WorkspacePinValue,
  WorkspaceUnarchiveSessionRequest,
  WorkspaceUnpinSessionRequest,
  WorkspaceValue,
  WorkspaceView,
} from './rc/packages/api/workspace-controller/src/types.ts'

type WorkspaceBaselineFrame = Extract<WorkspaceFollowFrame, { type: 'baseline' }>
export type _ClientTypesCheck = [
  RemoteSnapshotStream<WorkspaceBaselineFrame, WorkspaceFollowIncrement>,
  RemoteStreamCarrierError,
  ClientRemote,
  WorkspaceArchiveSessionRequest,
  WorkspaceArchiveValue,
  WorkspaceBaseline,
  WorkspaceCreateRequest,
  WorkspaceCreateValue,
  WorkspaceDeleteValue,
  WorkspaceFollowFrame,
  WorkspaceFollowIncrement,
  WorkspaceId,
  WorkspaceInsertSessionBeforeRequest,
  WorkspaceOrderValue,
  WorkspacePinSessionRequest,
  WorkspacePinValue,
  WorkspaceUnarchiveSessionRequest,
  WorkspaceUnpinSessionRequest,
  WorkspaceValue,
  WorkspaceView,
]
