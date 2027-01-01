# Independent Review — PLAN-259 (`@deepseek-ai/dsh-storage-sqlite`)

- **Reviewer**: `PLAN-259 Independent Reviewer` (`66ef76af-d40f-4675-a498-3256452eb54b`)
- **Commit Reviewed**: `9467a01` (follow-up spec-only guard for `restoredA` tag fallback `-1`)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Verdict**: **`VERDICT: PASS` (0 blockers)**

## Findings Summary
1. **Symbol / Export Parity**: `STORAGE_SQLITE_SCHEMA_VERSION`, `JournalMode`, `openDatabase` (`open_database`), `recordTableName` (`record_table_name`), `SqliteKvUnit` (`sqlite_kv_unit_create`), `name` (`PLUGIN_NAME`), `inject` (`inject_services`), `Config`, `SqliteStorageBackend`, and `apply` match upstream. All 5 blob hashes match `upstream/dsh.lock`.
2. **Behavioral Parity**: `user_version` check & stamp last, `journal_mode` upper-casing, null-byte path rejection, close-on-error, snapshot/restore rollback, `Object.create(null)` records map in `loadAll()`, `malformed-medium` on bad JSON, `unknown-state` with `AggregateError` cause on rollback failure, `needsVersionStamp` atomic update only when `changed > 0`, `setGlobal`/undeclared-table/double-open/`closed` guards, and `apply()` service registration & `ctx.effect` teardown all match upstream.
3. **Purity & Scope**: Zero `.rs`, zero forbidden tokens, LF only, no duplicate `use`/`pub use`, strictly scoped to `PLAN-259`.
4. **Mutation Tests**: All 5/5 mutations kill real invariants with strict `TS vs Auto divergence` (`Ran 4 tests in 916.259s — OK`).

## Non-Blocking Observations
- `schema.at:210`: literal `7` used instead of `TAG_FUNC`; minor unused imports/consts.
- `index.at`: unused helper `sb_call_1`.
- `unit.at:96-105`: handles top-level `toJSON`; nested `toJSON` delegates to `schemastery.index.js_json_stringify`.
