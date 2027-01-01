// Type-only verification probe for PLAN-259 (`@deepseek-ai/dsh-storage-sqlite`).
import {
  STORAGE_SQLITE_SCHEMA_VERSION,
  name,
  inject,
  Config,
  SqliteStorageBackend,
  apply,
  type JournalMode,
  type Config as SqliteStorageConfig,
} from './rc/packages/storage/storage-sqlite/src/index.ts'
import { openDatabase, recordTableName } from './rc/packages/storage/storage-sqlite/src/schema.ts'
import { SqliteKvUnit } from './rc/packages/storage/storage-sqlite/src/unit.ts'

export type CheckStorageSqliteTypes = [JournalMode, SqliteStorageConfig]
export {
  STORAGE_SQLITE_SCHEMA_VERSION,
  name,
  inject,
  Config,
  SqliteStorageBackend,
  apply,
  openDatabase,
  recordTableName,
  SqliteKvUnit,
}
