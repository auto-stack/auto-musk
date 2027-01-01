import {
  SESSION_QUERY_DEFAULT_PERSISTED_INSPECT_CONCURRENCY,
  SESSION_QUERY_DEFAULT_PREPARED_SESSION_CACHE_SIZE,
  SESSION_QUERY_READ_WINDOW_MAX,
  SessionQueryError,
  type SessionQueryErrorCode,
} from './rc/packages/session-query/session-query/src/config.ts'
import { SessionSearchCursor } from './rc/packages/session-query/session-query/src/cursor.ts'
import { assertSessionHeadersCompatible } from './rc/packages/session-query/session-query/src/sources.ts'
import { readColdSessionLog, type ColdSessionLog } from './rc/packages/session-query/session-query/src/cold-read.ts'
import { extractSessionEventText } from './rc/packages/session-query/session-query/src/extraction.ts'
import {
  buildSessionEventRecords,
  buildSessionEventSearchDocuments,
} from './rc/packages/session-query/session-query/src/documents.ts'
import {
  compileSessionTextFilter,
  filterSessionEventDocuments,
  filterSessionResults,
  materializeSessionEventResultFilters,
  materializeSessionResultFilters,
} from './rc/packages/session-query/session-query/src/filters.ts'
import {
  currentSurfaceEvents,
  eventRecords,
  traceEvent,
  traceSession,
} from './rc/packages/session-query/session-query/src/tracing.ts'
import type {
  SessionEventRecord,
  SessionEventResultFilter,
  SessionEventSearchDocument,
  SessionEventTrace,
  SessionLineageTrace,
  SessionRecord,
  SessionResultFilter,
} from './rc/packages/session-query/session-query/src/types.ts'

export type CheckSessionQueryCore = {
  readWin: typeof SESSION_QUERY_READ_WINDOW_MAX
  conc: typeof SESSION_QUERY_DEFAULT_PERSISTED_INSPECT_CONCURRENCY
  cache: typeof SESSION_QUERY_DEFAULT_PREPARED_SESSION_CACHE_SIZE
  err: SessionQueryError
  errCode: SessionQueryErrorCode
  cursor: ReturnType<typeof SessionSearchCursor>
  assertCompat: typeof assertSessionHeadersCompatible
  readCold: typeof readColdSessionLog
  coldLog: ColdSessionLog
  extract: typeof extractSessionEventText
  buildRecs: typeof buildSessionEventRecords
  buildDocs: typeof buildSessionEventSearchDocuments
  compileText: typeof compileSessionTextFilter
  filterSess: typeof filterSessionResults
  filterDocs: typeof filterSessionEventDocuments
  matSess: typeof materializeSessionResultFilters
  matDocs: typeof materializeSessionEventResultFilters
  evRecs: typeof eventRecords
  curSurf: typeof currentSurfaceEvents
  trEv: typeof traceEvent
  trSess: typeof traceSession
  tRec: SessionRecord
  tEvRec: SessionEventRecord
  tDoc: SessionEventSearchDocument
  tResFilter: SessionResultFilter
  tEvFilter: SessionEventResultFilter
  tEvTrace: SessionEventTrace
  tLinTrace: SessionLineageTrace
}
