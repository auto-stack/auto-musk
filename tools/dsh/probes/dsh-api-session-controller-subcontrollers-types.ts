// Type check probe for PLAN-218 (`@deepseek-ai/dsh-api-session-controller` 6 Host sub-controllers).
import type {} from './rc/packages/core/agent-default-model/src/index.ts'
import {
  EventListener,
  ListenerBuffer,
  ProjectionListener,
  eventItem,
  type EventItem,
} from './rc/packages/api/session-controller/src/history/listener.ts'
import { SessionAssistantStreamsListener } from './rc/packages/api/session-controller/src/history/assistant-stream.ts'
import {
  HistoryController,
  history,
  projections,
  resolveHistoryRequest,
  validateObservationAddress,
} from './rc/packages/api/session-controller/src/history/controller.ts'
import {
  StateListener,
  type VersionedSessionState,
} from './rc/packages/api/session-controller/src/state/listener.ts'
import { StateController } from './rc/packages/api/session-controller/src/state/controller.ts'
import { WebController } from './rc/packages/api/session-controller/src/web/controller.ts'

export type CheckSessionControllerSubcontrollers = {
  eventItemType: EventItem
  eventItemFn: typeof eventItem
  listenerBuffer: typeof ListenerBuffer
  eventListener: typeof EventListener
  projectionListener: typeof ProjectionListener
  assistantStreams: typeof SessionAssistantStreamsListener
  historyCtrl: typeof HistoryController
  historyFn: typeof history
  projectionsFn: typeof projections
  resolveReqFn: typeof resolveHistoryRequest
  validateObsFn: typeof validateObservationAddress
  versionedState: VersionedSessionState
  stateListener: typeof StateListener
  stateCtrl: typeof StateController
  webCtrl: typeof WebController
}
