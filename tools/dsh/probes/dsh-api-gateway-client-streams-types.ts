import type {
  RemoteStreamItem,
  RemoteStreamOptions,
} from './rc/packages/api/gateway/src/client/remote-stream.ts'
import type { RemoteSnapshotStreamOptions } from './rc/packages/api/gateway/src/client/snapshot-stream.ts'
import type {
  RemoteJournalChange,
  RemoteJournalFrame,
  RemoteJournalStreamOptions,
  RemoteStreamFactory,
} from './rc/packages/api/gateway/src/client/journal-stream.ts'
import {
  ClientUplinkQueue,
  RemoteStreamCarrierError,
  RemoteStreamMuxClient,
} from './rc/packages/api/gateway/src/client/stream-client.ts'
import { RemoteStream } from './rc/packages/api/gateway/src/client/remote-stream.ts'
import { RemoteSnapshotStream } from './rc/packages/api/gateway/src/client/snapshot-stream.ts'
import { RemoteJournalStream } from './rc/packages/api/gateway/src/client/journal-stream.ts'

export type _Check = {
  item: RemoteStreamItem<string>
  sopts: RemoteStreamOptions<string>
  snapOpts: RemoteSnapshotStreamOptions<{ n: number }, { d: number }>
  jframe: RemoteJournalFrame<{ id: number }, number, { items: number[] }>
  jchange: RemoteJournalChange<{ items: number[] }, { id: number }>
  sfactory: RemoteStreamFactory
  jopts: RemoteJournalStreamOptions<{ items: number[] }, { id: number }, number>
  carrierErr: RemoteStreamCarrierError
  uplink: ClientUplinkQueue
  mux: RemoteStreamMuxClient
  rs: RemoteStream<string>
  sn: RemoteSnapshotStream<{ n: number }, { d: number }>
  js: typeof RemoteJournalStream
}
