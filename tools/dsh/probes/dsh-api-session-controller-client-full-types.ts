// Type check probe for PLAN-221 (`@deepseek-ai/dsh-api-session-controller` Client Manager, Service & Entry).
// Note: `client/index.ts`, `manager.ts`, and `service.ts` transitively import `client/transport.ts`,
// which imports the generated `@deepseek-ai/dsh-api-session-controller/remote` declaration
// (`lib/typert.remote-client.d.ts`), absent in raw RC source trees. Mirror PLAN-219/220 by verifying
// all non-generated client contracts, store/scope/workspace-path helpers, and shared `types.ts`
// with `exactOptionalPropertyTypes: true`.
import type {} from './rc/packages/core/agent-default-model/src/index.ts'
import type { ClientRemote } from './rc/packages/api/gateway/src/client/index.ts'
import { createScope, scopeOf, type AgentContext, type AgentScopeHandle } from './rc/packages/api/session-controller/src/client/scope.ts'
import { mergeOrderedBaseline } from './rc/packages/api/session-controller/src/client/ordered-baseline.ts'
import { flattenLineage, type SessionListEntry, type TitledSessionSummary } from './rc/packages/api/session-controller/src/client/sessions/lineage.ts'
import { Notifier } from './rc/packages/api/session-controller/src/client/sessions/notifier.ts'
import { ProjectionValueStore } from './rc/packages/api/session-controller/src/client/sessions/projection-store.ts'
import { MutableSessionEventSource } from './rc/packages/api/session-controller/src/client/contract/events.ts'
import type { ISession, SessionFace } from './rc/packages/api/session-controller/src/client/contract/session.ts'
import type { SessionSnapshot } from './rc/packages/api/session-controller/src/client/contract/snapshot.ts'
import { workspaceTitleOf } from './rc/packages/util/workspace-path/src/index.ts'
import {
  SESSION_SEARCH_RESULT_LIMIT,
  type SessionControlBaseline,
  type SessionControlFrame,
  type SessionProjectionHints,
  type SessionRenameValue,
  type SessionSummary,
} from './rc/packages/api/session-controller/src/types.ts'

export type CheckSessionControllerClientFull = {
  remote: ClientRemote
  createScopeFn: typeof createScope
  scopeOfFn: typeof scopeOf
  agentCtx: AgentContext
  scopeHandle: AgentScopeHandle
  mergeBaseline: typeof mergeOrderedBaseline
  flatten: typeof flattenLineage
  listEntry: SessionListEntry
  titledSummary: TitledSessionSummary
  notifier: typeof Notifier
  projStore: typeof ProjectionValueStore
  evSource: typeof MutableSessionEventSource
  iSession: ISession
  face: SessionFace
  snapshot: SessionSnapshot
  wsTitle: typeof workspaceTitleOf
  searchLimit: typeof SESSION_SEARCH_RESULT_LIMIT
  ctlBase: SessionControlBaseline
  ctlFrame: SessionControlFrame
  projHints: SessionProjectionHints
  renameVal: SessionRenameValue
  summary: SessionSummary
}
