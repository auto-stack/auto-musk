# PLAN-229: `@deepseek-ai/dsh-api-remotes` Host BFF (`types.ts`, `remote-events.ts`, `index.ts`, **3/4 Files, Closes `packages/api/*` Host Layer 9/9**)

- **Status**: Completed & Archived
- **Scope**: Port `packages/api/remotes/src/{types,remote-events,index}.ts` (3/4 files) in pure Auto, completing **9/9** `packages/api/*` Host packages (`gateway`, `remote-access`, `settings-controller`, `job-controller`, `workspace-controller`, `workspace-files`, `terminal-controller`, `session-controller`, `remotes` Host). Defers only `packages/api/remotes/src/client/index.ts` (aggregates 30 `/remote` client bundles including unported UI/market/schedule packages) in `scc_deferred_sources`.
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Depends On**: `001`, `010`, `027`, `036`, `043`

## Acceptance Criteria
- [x] Pure Auto implementation (`packages/api/remotes/pac.at`, `src/{types,remote_events,index}.at`, `tests/dsh_api_remotes.spec.at`), zero `.rs`, zero FFI/CRLF/forbidden tokens (`extern "C"`, `use.rs`, `prop_own_value`).
- [x] Exact allowlist parity: all 31 entries in upstream order (29 `emit`, 2 `waterfall`, 5 `resources: { session }` readers, frozen singleton-cached).
- [x] `upstream/maps/packages/api/remotes/src/{types,remote-events,index}.toml` with `[gaps]` documenting injectable `node:os.homedir` seam and deferred `packages/api/remotes/src/client/index.ts`.
- [x] `upstream/dsh.lock` `[leaves."229"]` with `scc_deferred_sources = ["packages/api/remotes/src/client/index.ts"]`.
- [x] `check-source 229` PASS (`manifests=397 vendor=9 symbols=6`).
- [x] `compare 229` PASS (`vitest=6/6 auto_cases=4 traces=4 bin_sha256=28b1e6c489f5b348`, strict TS type probe with `exactOptionalPropertyTypes: true`).
- [x] Independent read-only review `VERDICT: PASS` (`blocking_findings: 0`, Round 1, `5b2d3e7f-bc83-4f8a-a1e0-35ce0742cf68`).
- [x] Full `unittest` `4/4 OK` (`Ran 4 tests in 1713.799s`, 8/8 mutations strictly killed by `"TS vs Auto divergence"`).
