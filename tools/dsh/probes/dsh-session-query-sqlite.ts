import { Context } from '@deepseek-ai/cordis'
import SqliteSessionQueryEngine, {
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
  normalizeSessionRequest,
  quoteFtsData,
  requestFingerprint,
  sanitizeFtsText,
} from './rc/packages/session-query/session-query-sqlite/src/query.ts'
import { openSearchDatabase } from './rc/packages/session-query/session-query-sqlite/src/schema.ts'
import { DatabaseSync } from 'node:sqlite'

function emit(obj: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify(obj)}`)
}

async function main() {
  // case 1
  {
    const limits = {
      defaultLimit: SESSION_QUERY_SQLITE_DEFAULT_LIMIT,
      maxLimit: SESSION_QUERY_SQLITE_MAX_LIMIT,
    }
    const norm = normalizeSessionRequest({
      query: '  hello   "world"  ',
      sessionFilters: [
        { kind: 'cwd', values: ['/b', null, '/a'] },
        { kind: 'availability', values: ['live'] },
      ],
      eventFilters: [{ kind: 'seq', from: 1, to: 9 }],
    }, limits)
    const sw = buildSessionWhere(norm.sessionFilters)
    const ew = buildEventWhere(norm.eventFilters)
    emit({
      case: 'case_1_query_normalization_and_where',
      step: 1,
      op: 'query_normalization_and_where',
      normQuery: norm.query,
      normLimit: norm.limit,
      sessionSql: sw.sql,
      sessionParams: sw.params,
      eventSql: ew.sql,
      eventParams: ew.params,
      quoted: quoteFtsData(norm.query),
      sanitized: sanitizeFtsText('a\uFDD0b\uFDD1c'),
      fingerprint: requestFingerprint(norm),
      snippet: makeSnippet('alpha   beta \uFDD0gamma\uFDD1 delta epsilon', 18),
    })
    console.log('CASE_PASS|case_1_query_normalization_and_where')
  }

  // case 2
  {
    const fs = await import('node:fs/promises')
    const os = await import('node:os')
    const path = await import('node:path')
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-279-probe-'))
    const badPath = path.join(dir, 'bad.db')
    const foreign = new DatabaseSync(badPath)
    foreign.exec('PRAGMA application_id = 999')
    foreign.close()
    const origClose = DatabaseSync.prototype.close
    let closeCalls = 0
    DatabaseSync.prototype.close = function (this: DatabaseSync) {
      closeCalls += 1
      return origClose.call(this)
    }
    let badErr = ''
    try {
      await openSearchDatabase(badPath, 'wal')
    } catch (e: any) {
      badErr = String(e?.message ?? e).replace(badPath, '/tmp/bad.db')
    } finally {
      DatabaseSync.prototype.close = origClose
    }
    const badClosed = closeCalls > 0

    const extraPath = path.join(dir, 'extra.db')
    const extraDb = new DatabaseSync(extraPath)
    extraDb.exec(`PRAGMA application_id = ${SESSION_QUERY_SQLITE_APPLICATION_ID}`)
    extraDb.exec('CREATE TABLE extra_tbl (id INTEGER PRIMARY KEY)')
    extraDb.close()
    let unrecognizedErr = ''
    try {
      await openSearchDatabase(extraPath, 'wal')
    } catch (e: any) {
      unrecognizedErr = String(e?.message ?? e).replace(extraPath, '/tmp/extra.db')
    }

    const oldPath = path.join(dir, 'old.db')
    const old = new DatabaseSync(oldPath)
    old.exec(`PRAGMA application_id = ${SESSION_QUERY_SQLITE_APPLICATION_ID}`)
    old.exec('CREATE TABLE search_state (singleton INTEGER PRIMARY KEY CHECK (singleton = 1), global_generation INTEGER NOT NULL) STRICT')
    old.exec('PRAGMA user_version = 7')
    old.close()
    const okDb = await openSearchDatabase(oldPath, 'delete')
    const verRow = okDb.prepare('PRAGMA user_version').get() as { user_version: number }
    const appRow = okDb.prepare('PRAGMA application_id').get() as { application_id: number }
    const jmRow = okDb.prepare('PRAGMA journal_mode').get() as { journal_mode: string }
    okDb.close()
    await fs.rm(dir, { recursive: true, force: true })

    emit({
      case: 'case_2_schema_validation_and_reset',
      step: 1,
      op: 'schema_validation_and_reset',
      schemaVer: verRow.user_version,
      appId: appRow.application_id,
      journalMode: jmRow.journal_mode,
      badErr,
      badClosed,
      unrecognizedErr,
    })
    console.log('CASE_PASS|case_2_schema_validation_and_reset')
  }

  // case 3
  {
    const ctx = new Context() as any
    ctx.provide('sessions', { list: () => [] })
    const cfg = SqliteSessionQueryEngine.Config({ path: ':memory:', openAt: 'never' })
    const eng = new SqliteSessionQueryEngine(ctx, cfg)
    let disabledCode = ''
    let disabledMsg = ''
    try {
      await eng.searchSessions({ query: 'hi' })
    } catch (e: any) {
      disabledCode = String(e?.code ?? '')
      disabledMsg = String(e?.message ?? e)
    }
    let blankPathCode = ''
    let blankPathMsg = ''
    try {
      new SqliteSessionQueryEngine(ctx, { path: '   ' })
    } catch (e: any) {
      blankPathCode = String(e?.code ?? '')
      blankPathMsg = String(e?.message ?? e)
    }
    let badLimitsMsg = ''
    try {
      new SqliteSessionQueryEngine(ctx, { path: ':memory:', defaultLimit: 50, maxLimit: 10 })
    } catch (e: any) {
      badLimitsMsg = String(e?.message ?? e)
    }
    const resolvedOpenAt = eng.config.openAt
    const resolvedJournalMode = eng.config.journalMode
    await eng.close()
    await ctx.fiber.dispose()

    emit({
      case: 'case_3_engine_config_never_and_bindings',
      step: 1,
      op: 'engine_config_never_and_bindings',
      pathKey: SESSION_QUERY_SQLITE_PATH_KEY,
      defLimit: SESSION_QUERY_SQLITE_DEFAULT_LIMIT,
      maxLimit: SESSION_QUERY_SQLITE_MAX_LIMIT,
      snippetChars: SESSION_QUERY_SQLITE_SNIPPET_CHARS,
      resolvedOpenAt,
      resolvedJournalMode,
      disabledCode,
      disabledMsg,
      blankPathCode,
      blankPathMsg,
      badLimitsMsg,
    })
    console.log('CASE_PASS|case_3_engine_config_never_and_bindings')
  }
  console.log('ALL_SPEC_PASS|3')
}

await main()
