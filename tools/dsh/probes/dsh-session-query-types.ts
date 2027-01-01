import {
  SessionCorpus,
  type LogicalProjectionResult,
  type LogicalSession,
  type LogicalSessionSource,
} from './rc/packages/session-query/session-query/src/corpus.ts'
import {
  SessionObservationReader,
  type SessionObservation,
  type SessionObservationOptions,
} from './rc/packages/session-query/session-query/src/observation.ts'
import SessionQueryEngine, {
  SessionQueryError,
  type Config,
} from './rc/packages/session-query/session-query/src/index.ts'

export type CheckSessionQueryFull = {
  corpus: SessionCorpus
  logical: LogicalSession
  source: LogicalSessionSource
  projRes: LogicalProjectionResult<string>
  reader: SessionObservationReader
  obs: SessionObservation
  obsOpts: SessionObservationOptions
  engine: SessionQueryEngine
  err: SessionQueryError
  cfg: Config
}
