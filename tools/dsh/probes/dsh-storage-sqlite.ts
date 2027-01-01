// Behavioral trace probe for PLAN-259 (`@deepseek-ai/dsh-storage-sqlite`).
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import * as storageSqlite from './rc/packages/storage/storage-sqlite/src/index.ts'
import { recordTableName } from './rc/packages/storage/storage-sqlite/src/schema.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

const DESC = { name: 'specimen', version: 1, tables: ['records'], hasGlobal: true }

async function main(): Promise<void> {
  // Case 1: constants and CRUD round-trip
  const b1 = new storageSqlite.SqliteStorageBackend(new storageSqlite.Config({ path: ':memory:' }))
  const u1 = await b1.kv.open(DESC)
  await u1.putRecord('records', 'k', { n: 1 })
  await u1.setGlobal({ g: 7 })
  const loaded = await u1.loadAll()
  const recK = (loaded.tables['records']?.['k'] as { n: number })
  const gVal = (loaded.global as { g: number }).g
  await u1.deleteRecords('records', ['k', 'missing', 'k'])
  const afterKeys = Object.keys((await u1.loadAll()).tables['records'] ?? {})
  await b1.close()
  emit('case_1_constants_and_crud', 1, 'constants', {
    schemaVersion: storageSqlite.STORAGE_SQLITE_SCHEMA_VERSION,
    name: storageSqlite.name,
    injectLen: storageSqlite.inject.length,
    inject0: storageSqlite.inject[0],
    tableName: recordTableName('specimen', 'records'),
  })
  emit('case_1_constants_and_crud', 2, 'crud', { n: recK.n, g: gVal, afterCount: afterKeys.length })
  console.log('CASE_PASS|case_1_constants_and_crud')

  // Case 2: validation, double-open, closed, and schema version-mismatch errors
  const dir = await mkdtemp(join(tmpdir(), 'dsh-259-probe-'))
  try {
    const b2 = new storageSqlite.SqliteStorageBackend(new storageSqlite.Config({ path: ':memory:' }))
    let badName = false
    try { await b2.kv.open({ name: 'Bad-Name', version: 1, tables: ['records'], hasGlobal: false }) } catch (e) {
      badName = String(e).includes('violates')
    }
    const alpha = await b2.kv.open({ name: 'alpha', version: 1, tables: ['records'], hasGlobal: false })
    let dupOpen = false
    try { await b2.kv.open({ name: 'alpha', version: 1, tables: ['records'], hasGlobal: false }) } catch (e) {
      dupOpen = String(e).includes('already open')
    }
    let noGlobal = false
    try { await alpha.setGlobal(1) } catch (e) {
      noGlobal = String(e).includes('declared no global slot')
    }
    let noTable = false
    try { await alpha.putRecord('nope', 'k', 1) } catch (e) {
      noTable = String(e).includes('declared no table')
    }
    await b2.close()
    let closedCode = ''
    try { await b2.kv.open({ name: 'beta', version: 1, tables: ['records'], hasGlobal: false }) } catch (e) {
      closedCode = (e as { code?: string }).code ?? ''
    }

    const badVerPath = join(dir, 'badver.db')
    const rawBad = new DatabaseSync(badVerPath)
    rawBad.exec('PRAGMA user_version = 99')
    rawBad.close()
    const bVer = new storageSqlite.SqliteStorageBackend(new storageSqlite.Config({ path: badVerPath }))
    let verCode = ''
    try { await bVer.kv.open({ name: 'specimen', version: 1, tables: ['records'], hasGlobal: false }) } catch (e) {
      verCode = (e as { code?: string }).code ?? ''
    }
    await bVer.close()

    emit('case_2_guards_and_errors', 1, 'validation', { badName, dupOpen, noGlobal, noTable })
    emit('case_2_guards_and_errors', 2, 'error_codes', { closedCode, verCode })
    console.log('CASE_PASS|case_2_guards_and_errors')

    // Case 3: transactional rollback + malformed-medium
    const rbPath = join(dir, 'rb.db')
    const b3 = new storageSqlite.SqliteStorageBackend(new storageSqlite.Config({ path: rbPath }))
    const u3 = await b3.kv.open(DESC)
    await u3.putRecord('records', 'a', 1)
    await u3.putRecord('records', 'b', 2)
    const rawRb = new DatabaseSync(rbPath)
    rawRb.exec('CREATE TRIGGER block_b BEFORE DELETE ON "u_specimen_records" WHEN old.key = \'b\' BEGIN SELECT RAISE(ABORT, \'blocked\'); END')
    let rbThrew = false
    try { await u3.deleteRecords('records', ['a', 'b']) } catch (e) {
      rbThrew = String(e).includes('blocked')
    }
    const restoredA = (await u3.loadAll()).tables['records']?.['a'] as number
    rawRb.exec('DROP TRIGGER block_b')
    rawRb.prepare('UPDATE "u_specimen_records" SET value = ? WHERE key = ?').run('{bad json', 'a')
    rawRb.close()
    let malformedCode = ''
    try { await u3.loadAll() } catch (e) {
      malformedCode = (e as { code?: string }).code ?? ''
    }
    await b3.close()

    emit('case_3_rollback_and_malformed', 1, 'rollback', { rbThrew, restoredA })
    emit('case_3_rollback_and_malformed', 2, 'malformed', { malformedCode })
    console.log('CASE_PASS|case_3_rollback_and_malformed')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
  console.log('ALL_SPEC_PASS|3')
}

await main()
