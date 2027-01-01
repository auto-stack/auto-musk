# PLAN-228: `@deepseek-ai/dsh-api-session-controller` Batch 8 (`index.ts`, **40/40 Package Closure**)

- **Status**: Completed & Archived
- **Scope**: Port `packages/api/session-controller/src/index.ts` (651L) in pure Auto, closing `@deepseek-ai/dsh-api-session-controller` at **40/40** (`scc_deferred_sources = []`).
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Depends On**: `001`–`227` (including `037` `@deepseek-ai/dsh-native-command` and `227` `@deepseek-ai/dsh-util-time` Batch 1).

## Acceptance Criteria
- [x] Pure Auto implementation (`packages/api/session-controller/src/index.at`), updated `pac.at` (`+ native_command`, `+ dsh_util_time`), zero `.rs`, zero FFI/CRLF/forbidden tokens.
- [x] `upstream/maps/packages/api/session-controller/src/index.toml` with `[gaps]` documenting `node:os.hostname` and `process.cwd()` injectable host seams.
- [x] `upstream/dsh.lock` `[leaves."228"]` with `scc_deferred_sources = []` (**40/40 full package closure**).
- [x] `check-source 228` PASS (`manifests=397 vendor=9 symbols=5`).
- [x] `compare 228` PASS (`vitest=64/64 auto_cases=4 traces=4 bin_sha256=cb8d9338ded3ebec`).
- [x] Independent read-only review `VERDICT: PASS` (`blocking_findings: 0`).
- [x] Full `unittest` `4/4 OK` (`Ran 4 tests in 5103.577s`, 8/8 mutations strictly killed by `"TS vs Auto divergence"`).
