import type { TypertResource } from './rc/packages/typert/protocol/src/index.ts'
import type {
  RemoteAccessAction,
  RemoteAccessBaseline,
  RemoteAccessBinding,
  RemoteAccessCondition,
  RemoteAccessDecision,
  RemoteAccessDeniedDetails,
  RemoteAccessEndpoint,
  RemoteAccessFrame,
  RemoteAccessGrant,
  RemoteAccessPolicy,
  RemoteAccessRequest,
  RemoteAccessRole,
} from './rc/packages/api/remote-access/src/index.ts'
import {
  REMOTE_ACCESS_SNAPSHOT_KEY,
  RemoteAccessService,
} from './rc/packages/api/remote-access/src/index.ts'
import type { Baseline } from './rc/packages/api/remote-access/src/client/state.ts'
import {
  ClientAccessState,
  parseInjectedBaseline,
} from './rc/packages/api/remote-access/src/client/state.ts'
import type { AccessEffect } from './rc/packages/api/remote-access/src/client/when-allowed.ts'
import { whenAllowed } from './rc/packages/api/remote-access/src/client/when-allowed.ts'

declare module './rc/packages/typert/protocol/src/index.ts' {
  interface TypertResourceMap {
    'probe-room': TypertResource<string>
  }
}

export type _Check = {
  action: RemoteAccessAction
  baseline: RemoteAccessBaseline
  binding: RemoteAccessBinding
  cond: RemoteAccessCondition<'global'>
  dec: RemoteAccessDecision
  denied: RemoteAccessDeniedDetails
  ep: RemoteAccessEndpoint
  frame: RemoteAccessFrame
  grant: RemoteAccessGrant
  policy: RemoteAccessPolicy<{ kind: 'owner' }>
  req: RemoteAccessRequest<{ kind: 'owner' }>
  role: RemoteAccessRole<'global'>
  snapKey: typeof REMOTE_ACCESS_SNAPSHOT_KEY
  svc: typeof RemoteAccessService
  cb: Baseline
  cst: typeof ClientAccessState
  pib: typeof parseInjectedBaseline
  eff: AccessEffect
  wa: typeof whenAllowed
}
