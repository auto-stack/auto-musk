# Delivery Report: PLAN-231 (`@deepseek-ai/dsh-client-connection` Batch 2, Host 3/18)

- **Status**: Completed, Reviewed (`VERDICT: PASS`, `blocking_findings: 0`), Verified (`4/4 OK`, 8/8 mutations killed)
- **Frozen Upstream**: `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Files Ported (Host 3/18, cumulative 12/18)**:
  - `packages/client/connection/src/http_bridge.at` ← `http-bridge.ts` (`61d89c01276d0d2f83c62fa07f347382efe6218b`)
  - `packages/client/connection/src/rpc_host.at` ← `rpc-host.ts` (`88e7b48baa54df58392b0f1bcec6d4416cb30c7a`)
  - `packages/client/connection/src/index.at` ← `index.ts` (`d563cd40e83f6048dd993f297650f821f6921d62`)
- **Deferred**: Exact 6 Client files (`src/client/{api,connection,index,random-uuid,rpc,socket}.ts`) in `scc_deferred_sources` → `PLAN-232`.
- **Verification**:
  - `check-source 231`: PASS (`manifests=397 vendor=9 symbols=7`)
  - `compare 231`: PASS (`vitest=85/85 auto_cases=4 traces=4 bin_sha256=9e17fdda70a7c6b8`, `binary-rpc` 43 + `fetch-routes` 5 + `http-bridge` 7 + `node-half` 30, serialized workers + 60s timeout)
  - Independent Review (Round 2): `VERDICT: PASS`, `blocking_findings: 0` (fixed `createPeer`/`authorizeIndex` reading `_owner` instead of `ctx`)
  - Full `unittest` (`tests.test_dsh_231_client_connection_host`): `Ran 4 tests in 2232.896s — OK` (8/8 mutations strictly killed by `"TS vs Auto divergence"`)
- **Key Fixes During Bring-Up**:
  - Switched both TS and Auto probes to real Cordis `Context` (`new Context()` / `Context.new().js_val`) so `Service`, `Peer`, `effect`, `inject`, `on`, and `waterfall` run end-to-end.
  - Updated `RhProxyHandler` to use `create_proxy` + full `JsProxyHandler` spec (`trap_get`, `trap_set`, `trap_has`, `trap_apply`, `clone_handler`), passing `proxied` to `Service.construct` and using `prop.str_key.clone()` on `JsKey`.
  - Added `rh_error_string` to match JS `String(error)` formatting (`"handler failure: Error: kaboom"`).
  - Scheduled mock `drain` event as a microtask via `promise_then` in `dsh_client_connection_host.spec.at` to match TS `queueMicrotask`.
  - Renamed reserved local variable `routes` → `route_map`, removed 3 duplicate private `use` imports in `index.at`, and switched `set_sym` → `set_prop(JsKey.sym(...), ...)` in the Auto spec.
