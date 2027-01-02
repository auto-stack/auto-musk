# Delivery Report: PLAN-232 (`@deepseek-ai/dsh-client-connection` Batch 3, Client 6/18 — closes 18/18)

- **Status**: Completed, Reviewed (`VERDICT: PASS`, `blocking_findings: 0`), Verified (`4/4 OK`, 8/8 mutations killed)
- **Frozen Upstream**: `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Files Ported (Client 6/18, closing `@deepseek-ai/dsh-client-connection` 18/18)**:
  - `packages/client/connection/src/client/random_uuid.at` ← `src/client/random-uuid.ts` (`dc3106bd8615b2a96fd60807c2cbf970cf4e4cb3`)
  - `packages/client/connection/src/client/api.at` ← `src/client/api.ts` (`a3de74c4feff4b67ccde7a308f2f98ec1ed77a39`)
  - `packages/client/connection/src/client/socket.at` ← `src/client/socket.ts` (`a872f2c738fa74a625903a6069f4d2e3923e3b78`)
  - `packages/client/connection/src/client/rpc.at` ← `src/client/rpc.ts` (`c5d5c9b39460f40d6454766ceba759f558418fe0`)
  - `packages/client/connection/src/client/connection.at` ← `src/client/connection.ts` (`115f8fb7daf04b7b1a644553f75bb1b36c3355f9`)
  - `packages/client/connection/src/client/index.at` ← `src/client/index.ts` (`501b7280adba3e81497f5027edd3b1db575cf55b`)
- **Deferred**: None (`scc_deferred_sources = []`).
- **Verification**:
  - `check-source 232`: PASS (`manifests=397 vendor=9 symbols=10`)
  - `compare 232`: PASS (`vitest=64/64 auto_cases=4 traces=4 bin_sha256=5051d4c0f7b63067`: `api-helpers` 2 + `client-apply` 22 + `connection` 35 + `generation` 1 + `socket` 4)
  - Independent Review (Round 1): `VERDICT: PASS`, `blocking_findings: 0`
  - Full `unittest` (`tests.test_dsh_232_client_connection_client`): `Ran 4 tests in 2256.734s — OK` (8/8 mutations strictly killed by `"TS vs Auto divergence"`)
- **Key Fixes During Bring-Up**:
  - Aligned `cc_loop_step` offline-before-retry ordering, `retryDelay` creation before `emitState('disconnected')`, and attempt-1 backoff sleep when `!immediate`.
  - Replaced `JsVal.of_f64` → `JsVal.of_float`, `JsVal.promise_ctor()` → `promise_with_resolvers()`, uninitialized/hex `i64` in `random_uuid.at` → overflow-free `i64` LCG fallback, removed 3 duplicate private `use` imports in `client/index.at`, fixed `!ci_gp(...).same_ref(...)` precedence, and aligned all 6 TOML maps to `auto-musk.symbol-map/v1`.
