# Delivery Report: PLAN-229 (`@deepseek-ai/dsh-api-remotes` Host BFF, 3/4 Files, **Closes `packages/api/*` Host Layer 9/9**)

- **Package**: `@deepseek-ai/dsh-api-remotes` Host BFF (3/4 files; completes **9/9** `packages/api/*` Host packages; `scc_deferred_sources = ["packages/api/remotes/src/client/index.ts"]`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Deliverables**:
  - `packages/api/remotes/pac.at` (`name: "dsh_api_remotes"`, deps: `cosmokit`, `cordis`, `dsh_scope`, `util_values`)
  - `packages/api/remotes/src/types.at` (`ApiRemoteForwardedEvent`)
  - `packages/api/remotes/src/remote_events.at` (all 31 allowlist entries in upstream order: 29 `emit`, 2 `waterfall`, 5 with `resources: { session }` readers, frozen singleton-cached)
  - `packages/api/remotes/src/index.at` (`remotes_inject`, `apply`, `api_remotes_plugin`, `set_homedir_provider`/`reset_homedir_provider`, `remoteEventSource`, head-indexed O(1) FIFO `RemoteEventQueue` with microtask `ar_q_wake` & lazy `started` `AsyncGenerator` semantics, `Symbol.asyncIterator`, `ar_assert_json_args`, `ar_forward_waterfall`, scoped `carrier_key_of(this_arg)`)
  - `packages/api/remotes/tests/dsh_api_remotes.spec.at`
  - `tools/dsh/probes/dsh-api-remotes{,-types}.ts`
  - `upstream/maps/packages/api/remotes/src/{types,remote-events,index}.toml`
  - `tests/test_dsh_229_api_remotes.py`
  - Lock/harness registration: `upstream/dsh.lock` (`[leaves."229"]`, `scc_deferred_sources = ["packages/api/remotes/src/client/index.ts"]`), `tools/dsh/verify.py` (`PLAN_SPECS["229"]`, `ts_typeprobe_dts_refs` for `vendor/schemastery`, `permission-presets/types`, `web/types`)
- **Verification**:
  - `check-source 229`: `PASS plan=229 commit=9c2670d3bce5275e0d1610272958121af87787bb manifests=397 vendor=9 symbols=6`
  - `compare 229`: `PASS plan=229 vitest=6/6 auto_cases=4 traces=4 bin_sha256=28b1e6c489f5b348`
  - Independent review: `VERDICT: PASS` (`blocking_findings: 0`, Round 1, `5b2d3e7f-bc83-4f8a-a1e0-35ce0742cf68`)
  - Full `unittest`: `Ran 4 tests in 1713.799s — OK` (8/8 mutations strictly killed by `"TS vs Auto divergence"`)
