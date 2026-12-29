import type {
  ClientRemote,
  RemoteHostFacts,
} from './rc/packages/api/gateway/src/client/index.ts'
import type { RemoteEventStreamOpener } from './rc/packages/api/gateway/src/client/remote-events.ts'
import {
  apply,
  cancelledFailure,
  carrierFailure,
  inject,
  isRemoteFailure,
} from './rc/packages/api/gateway/src/client/index.ts'
import { ClientRemoteEvents } from './rc/packages/api/gateway/src/client/remote-events.ts'

export type _Check = {
  remote: ClientRemote
  host: RemoteHostFacts
  opener: RemoteEventStreamOpener
  inj: typeof inject
  app: typeof apply
  cf: typeof carrierFailure
  xcl: typeof cancelledFailure
  irf: typeof isRemoteFailure
  re: typeof ClientRemoteEvents
}
