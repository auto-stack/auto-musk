# PLAN-227: `@deepseek-ai/dsh-util-time` Batch 1 (`instant.ts`, `duration.ts`, `recurrence.ts`, `index.ts`)

- **Status**: Completed & Archived
- **Scope**: Port 4/6 source files of `@deepseek-ai/dsh-util-time` (`packages/util/time/src/{instant,duration,recurrence,index}.ts`) in pure Auto, unlocking `canonicalClientTimeZone` for `PLAN-228` (`@deepseek-ai/dsh-api-session-controller` `src/index.ts`, 40/40 closure).
- **Deferred (`scc_deferred_sources`)**: `packages/util/time/src/cron.ts`, `packages/util/time/src/rrule.ts`.
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Depends On**: `010`, `027`

## Acceptance Criteria
- [x] Pure Auto implementation (`packages/util/time/pac.at`, `src/{instant,duration,recurrence,index}.at`), zero `.rs`, zero FFI/CRLF/forbidden tokens.
- [x] 4 symbol maps under `upstream/maps/packages/util/time/src/{instant,duration,recurrence,index}.toml` with `[gaps]` documenting `@js-temporal/polyfill` and ICU tzdb hooks.
- [x] `check-source 227` PASS (`manifests=397 vendor=9 symbols=14`).
- [x] `compare 227` PASS (`vitest=36/36 auto_cases=4 traces=4 bin_sha256=0d7d6347ed2189c6`).
- [x] Independent read-only review `VERDICT: PASS` (`blocking_findings: 0`).
- [x] Full `unittest` `4/4 OK` (`Ran 4 tests in 1326.465s`, 8/8 mutations strictly killed by `"TS vs Auto divergence"`).
