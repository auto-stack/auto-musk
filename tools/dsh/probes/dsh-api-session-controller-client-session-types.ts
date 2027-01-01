// Type check probe for PLAN-220 (`@deepseek-ai/dsh-api-session-controller/client/sessions/session`).
// Note: `client/sessions/session.ts` imports `../transport.ts`, which imports the generated
// `@deepseek-ai/dsh-api-session-controller/remote` declaration (`lib/typert.remote-client.d.ts`),
// absent in raw RC source trees. Mirror PLAN-219 by verifying all non-generated session contracts
// and client dependencies (`SessionFace`, `SessionSnapshot`, `BeginSubmissionInput`, `SubmissionHandle`,
// `ClientRemote`, `ProjectionValueStore`, `ClientAssistantStream`, `Notifier`, `MutableSessionEventSource`,
// and shared `types.ts`) with exactOptionalPropertyTypes enabled.
import type {} from './rc/packages/core/agent-default-model/src/index.ts'
import type { ClientRemote } from './rc/packages/api/gateway/src/client/index.ts'
import { MutableSessionEventSource } from './rc/packages/api/session-controller/src/client/contract/events.ts'
import type {
  BeginSubmissionInput,
  ISession,
  PendingSubmissionRetirement,
  ProjectionsFace,
  SessionFace,
  SubmissionHandle,
} from './rc/packages/api/session-controller/src/client/contract/session.ts'
import type {
  OpenState,
  PendingSubmission,
  PromptError,
  SessionSnapshot,
} from './rc/packages/api/session-controller/src/client/contract/snapshot.ts'
import { ClientAssistantStream } from './rc/packages/api/session-controller/src/client/sessions/assistant-stream.ts'
import { Notifier } from './rc/packages/api/session-controller/src/client/sessions/notifier.ts'
import { ProjectionValueStore } from './rc/packages/api/session-controller/src/client/sessions/projection-store.ts'
import type {
  PromptContentPart,
  QueueAction,
  SessionAddress,
  SessionAssistantStreamBaseline,
  SessionProjectionBaseline,
  SessionRequestId,
} from './rc/packages/api/session-controller/src/types.ts'

export type CheckSessionControllerClientSession = {
  remote: ClientRemote
  beginSub: BeginSubmissionInput
  retire: PendingSubmissionRetirement
  subHandle: SubmissionHandle
  projFace: ProjectionsFace
  iSession: ISession
  face: SessionFace
  openState: OpenState
  pending: PendingSubmission
  promptErr: PromptError
  snapshot: SessionSnapshot
  evSource: typeof MutableSessionEventSource
  assistantStream: typeof ClientAssistantStream
  notifier: typeof Notifier
  projStore: typeof ProjectionValueStore
  promptPart: PromptContentPart
  queueAction: QueueAction
  sessionAddress: SessionAddress
  asBase: SessionAssistantStreamBaseline
  projBase: SessionProjectionBaseline
  reqId: SessionRequestId
}
