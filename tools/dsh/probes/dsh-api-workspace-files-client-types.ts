// Note: `client/remote.ts` imports the generated `@deepseek-ai/dsh-api-workspace-files/remote`
// declaration (`lib/typert.remote-client.d.ts`), which is absent in raw RC source trees, and
// `client/index.ts` pulls in `@deepseek-ai/dsh-client-ui-renderer` (`.tsx`).
// Mirror PLAN-211 by checking the package wire contract, gateway client types, and address parser directly here.
import type { Context } from '@deepseek-ai/cordis'
import type { ClientRemote } from './rc/packages/api/gateway/src/client/index.ts'
import type {
  WorkspaceFileChange,
  WorkspaceFileStat,
  WorkspaceFileWatchFrame,
} from './rc/packages/api/workspace-files/src/types.ts'
import type { parseFileAddress } from './rc/packages/util/workspace-path/src/index.ts'

export type CheckClientApi = {
  ctx: Context
  remote: ClientRemote
  change: WorkspaceFileChange
  stat: WorkspaceFileStat
  watchFrame: WorkspaceFileWatchFrame
  parseAddr: typeof parseFileAddress
}
