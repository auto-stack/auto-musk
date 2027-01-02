import type { Context } from '@deepseek-ai/cordis'
import SqliteSessionQueryEngine, {
  type Config,
  type OpenAt,
  SESSION_QUERY_SQLITE_APPLICATION_ID,
  SESSION_QUERY_SQLITE_DEFAULT_LIMIT,
  SESSION_QUERY_SQLITE_MAX_LIMIT,
  SESSION_QUERY_SQLITE_PATH_KEY,
  SESSION_QUERY_SQLITE_SCHEMA_VERSION,
  SESSION_QUERY_SQLITE_SNIPPET_CHARS,
} from './rc/packages/session-query/session-query-sqlite/src/index.ts'
import {
  buildEventWhere,
  buildSessionWhere,
  makeSnippet,
  normalizeEventRequest,
  normalizeSessionRequest,
  quoteFtsData,
  requestFingerprint,
  sanitizeFtsText,
} from './rc/packages/session-query/session-query-sqlite/src/query.ts'
import { type JournalMode, openSearchDatabase } from './rc/packages/session-query/session-query-sqlite/src/schema.ts'

export const _consts = [
  SESSION_QUERY_SQLITE_APPLICATION_ID,
  SESSION_QUERY_SQLITE_DEFAULT_LIMIT,
  SESSION_QUERY_SQLITE_MAX_LIMIT,
  SESSION_QUERY_SQLITE_PATH_KEY,
  SESSION_QUERY_SQLITE_SCHEMA_VERSION,
  SESSION_QUERY_SQLITE_SNIPPET_CHARS,
]
export type _Types = [Config, OpenAt, JournalMode]
export const _ctor: new (ctx: Context, config: Config) => SqliteSessionQueryEngine = SqliteSessionQueryEngine
export const _helpers = {
  openSearchDatabase,
  buildEventWhere,
  buildSessionWhere,
  makeSnippet,
  normalizeEventRequest,
  normalizeSessionRequest,
  quoteFtsData,
  requestFingerprint,
  sanitizeFtsText,
}
