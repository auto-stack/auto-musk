// Type check probe for PLAN-219 (`@deepseek-ai/dsh-api-session-controller` Client Core).
// Note: `client/transport.ts` imports the generated `@deepseek-ai/dsh-api-session-controller/remote`
// declaration (`lib/typert.remote-client.d.ts`), which is absent in raw RC source trees;
// `client/sessions/remotes.ts` imports `SessionRemote` from `../transport.ts`;
// `client/contract/sessions.ts` imports `PLAN-220` modules (`../sessions/{manager,service}.ts`, `../index.ts`).
// Mirror PLAN-211/213/215/216 by checking all 12 non-generated client core modules plus `ClientRemote` and shared `types.ts`.
import type {} from './rc/packages/core/agent-default-model/src/index.ts'
import type { ClientRemote } from './rc/packages/api/gateway/src/client/index.ts'
import {
  MutableSessionEventSource,
  type AssistantLiveChunkEvent,
  type SessionAssistantSettlementEntry,
  type SessionEventChange,
  type SessionEventLike,
  type SessionEventLikeEntry,
  type SessionEventSource,
  type SessionEventWindow,
  type SessionLiveEventEntry,
  type SessionTransientEventEntry,
} from './rc/packages/api/session-controller/src/client/contract/events.ts'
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
  PendingSubmissionAttachment,
  PendingSubmissionFileAttachment,
  PendingSubmissionImage,
  PendingSubmissionImageAttachment,
  PendingSubmissionPlacement,
  PromptError,
  SessionSnapshot,
} from './rc/packages/api/session-controller/src/client/contract/snapshot.ts'
import { mergeOrderedBaseline } from './rc/packages/api/session-controller/src/client/ordered-baseline.ts'
import {
  createScope,
  scopeIdentityOf,
  scopeOf,
  type AgentContext,
  type AgentScopeHandle,
} from './rc/packages/api/session-controller/src/client/scope.ts'
import { assertSessionWireEvent } from './rc/packages/api/session-controller/src/client/session-wire-event.ts'
import { resolvedClientTimeZone } from './rc/packages/api/session-controller/src/client/time-zone.ts'
import {
  historyEntries,
  historyRecordFirstSeq,
  historyRecordLastSeq,
} from './rc/packages/api/session-controller/src/client/sessions/history-records.ts'
import {
  flattenLineage,
  type SessionListEntry,
  type TitledSessionSummary,
} from './rc/packages/api/session-controller/src/client/sessions/lineage.ts'
import { Notifier } from './rc/packages/api/session-controller/src/client/sessions/notifier.ts'
import {
  ProjectionValueStore,
  type ProjectionsBaseline,
  type SessionProjectionMap,
  type UseProjection,
} from './rc/packages/api/session-controller/src/client/sessions/projection-store.ts'
import {
  ClientAssistantStream,
  type ClientAssistantStreamResult,
} from './rc/packages/api/session-controller/src/client/sessions/assistant-stream.ts'
import {
  SESSION_SEARCH_RESULT_LIMIT,
  SESSION_SEARCH_SNIPPET_MAX_CODE_POINTS,
  type SessionControlFrame,
  type SessionHistoryRecord,
  type SessionPage,
  type SessionPageRequest,
} from './rc/packages/api/session-controller/src/types.ts'

export type CheckSessionControllerClientCore = {
  remote: ClientRemote
  // contract/events
  liveChunk: AssistantLiveChunkEvent
  evLike: SessionEventLike
  evLikeEntry: SessionEventLikeEntry
  evLiveEntry: SessionLiveEventEntry
  evSettleEntry: SessionAssistantSettlementEntry
  evTransEntry: SessionTransientEventEntry
  evChange: SessionEventChange
  evWindow: SessionEventWindow
  evSource: SessionEventSource
  evMut: typeof MutableSessionEventSource
  // contract/session
  retire: PendingSubmissionRetirement
  beginSub: BeginSubmissionInput
  subHandle: SubmissionHandle
  projFace: ProjectionsFace
  iSession: ISession
  sessionFace: SessionFace
  // contract/snapshot
  pImg: PendingSubmissionImage
  pImgAtt: PendingSubmissionImageAttachment
  pFileAtt: PendingSubmissionFileAttachment
  pAtt: PendingSubmissionAttachment
  pPlace: PendingSubmissionPlacement
  pSub: PendingSubmission
  openState: OpenState
  promptErr: PromptError
  snap: SessionSnapshot
  // ordered-baseline
  mergeFn: typeof mergeOrderedBaseline
  // scope
  agentCtx: AgentContext
  agentScopeHandle: AgentScopeHandle
  createScopeFn: typeof createScope
  scopeOfFn: typeof scopeOf
  scopeIdentityOfFn: typeof scopeIdentityOf
  // session-wire-event
  assertWireFn: typeof assertSessionWireEvent
  // time-zone
  tzFn: typeof resolvedClientTimeZone
  // sessions/history-records
  histEntriesFn: typeof historyEntries
  histFirstFn: typeof historyRecordFirstSeq
  histLastFn: typeof historyRecordLastSeq
  // sessions/lineage
  titled: TitledSessionSummary
  listEntry: SessionListEntry
  flattenFn: typeof flattenLineage
  // sessions/notifier
  notifierCls: typeof Notifier
  // sessions/projection-store
  projMap: SessionProjectionMap
  useProj: UseProjection
  projBase: ProjectionsBaseline
  projStoreCls: typeof ProjectionValueStore
  // sessions/assistant-stream
  casRes: ClientAssistantStreamResult
  casCls: typeof ClientAssistantStream
  // transport shared wire types
  searchLim: typeof SESSION_SEARCH_RESULT_LIMIT
  snippetLim: typeof SESSION_SEARCH_SNIPPET_MAX_CODE_POINTS
  ctlFrame: SessionControlFrame
  histRec: SessionHistoryRecord
  page: SessionPage
  pageReq: SessionPageRequest
}
