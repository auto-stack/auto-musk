// Type check probe for PLAN-217 (`@deepseek-ai/dsh-api-session-controller` core 10 modules).
import type {} from './rc/packages/core/agent-default-model/src/index.ts'
import { ArchivedSessionGate, underArchivedSession } from './rc/packages/api/session-controller/src/archived-session-gate.ts'
import { SessionAssistantStreamAccumulator } from './rc/packages/api/session-controller/src/assistant-stream.ts'
import {
  buildModelCatalog,
  hasProviderApiKey,
  modelAvailable,
} from './rc/packages/api/session-controller/src/catalog.ts'
import {
  continuationProjectionDefinition,
  type ContinuationState,
} from './rc/packages/api/session-controller/src/continuation.ts'
import { SessionControlController } from './rc/packages/api/session-controller/src/control.ts'
import { SessionFileReferences } from './rc/packages/api/session-controller/src/file-references.ts'
import {
  DEFAULT_MAX_MESSAGES,
  addressId,
  entryFor,
  pageRecords,
  paginate,
  rejectNotFound,
  validateAddress,
  validateHistoryWindow,
} from './rc/packages/api/session-controller/src/history.ts'
import { SessionMediaReferences } from './rc/packages/api/session-controller/src/media-references.ts'
import type {} from './rc/packages/api/session-controller/src/remote-events.ts'
import type {
  ModelCatalog,
  ModelSelection,
  SessionAddress,
  SessionControlFrame,
  SessionHistoryRecord,
  SessionPage,
  SessionPageRequest,
} from './rc/packages/api/session-controller/src/types.ts'

export type CheckSessionControllerCore = {
  gate: typeof ArchivedSessionGate
  underArchived: typeof underArchivedSession
  accCtor: typeof SessionAssistantStreamAccumulator
  buildCatalog: typeof buildModelCatalog
  hasKey: typeof hasProviderApiKey
  available: typeof modelAvailable
  contDef: typeof continuationProjectionDefinition
  contState: ContinuationState
  ctrlCtor: typeof SessionControlController
  fileRefsCtor: typeof SessionFileReferences
  defaultMax: typeof DEFAULT_MAX_MESSAGES
  addrId: typeof addressId
  entry: typeof entryFor
  records: typeof pageRecords
  paginateFn: typeof paginate
  rejectFn: typeof rejectNotFound
  validateAddr: typeof validateAddress
  validateWin: typeof validateHistoryWindow
  mediaRefs: typeof SessionMediaReferences
  catalog: ModelCatalog
  selection: ModelSelection
  address: SessionAddress
  ctrlFrame: SessionControlFrame
  histRecord: SessionHistoryRecord
  page: SessionPage
  pageReq: SessionPageRequest
}
