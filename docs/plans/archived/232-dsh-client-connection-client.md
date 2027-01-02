# PLAN-232: `@deepseek-ai/dsh-client-connection` Batch 3 (**Client 6/18 Files — CLOSES 18/18**)

- **Status**: Completed & Archived
- **Scope**: Port final 6/18 Client files of `@deepseek-ai/dsh-client-connection` in pure Auto: `client/random-uuid.ts`, `client/api.ts`, `client/socket.ts`, `client/rpc.ts`, `client/connection.ts`, and `client/index.ts`. Drops `scc_deferred_sources` (`[]`), **closing `@deepseek-ai/dsh-client-connection` 18/18**.
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Depends On**: `230`, `231` (and prerequisites `010`, `022`, `027`, `043`, `044`, `080`)

## Acceptance Criteria
- [x] Pure Auto implementation (`packages/client/connection/src/client/{random_uuid,api,socket,rpc,connection,index}.at`, `tests/dsh_client_connection_client.spec.at`), zero `.rs`, zero FFI/CRLF/forbidden tokens (`extern "C"`, `use.rs`, `prop_own_value`).
- [x] `random_uuid.at`: RFC 4122 v4 formatting (`0x40`/`0x80` masks, lowercase `8-4-4-4-12`), `set_random_bytes_provider` seam + overflow-free `i64` LCG fallback.
- [x] `api.at`: `result_of`, re-exports `rpc_id` & `transport_error`.
- [x] `socket.at`: `open_connection_web_socket` (`baseUrl ?? document.baseURI`, exact missing-baseUrl error, relative path normalization, `https:` → `wss:` / `ws:` upgrade, injectable seams).
- [x] `rpc.at`: `create_web_connection_rpc` (`assertTarget`, document-relative `POST`, `!response.ok`, JSON vs `multipart/form-data` binary decoding with attachment/path/null-placeholder/leftover-fields checks, `signal?.throwIfAborted()`, `rpcId` mismatch check, conditional `open` requiring `/api`).
- [x] `connection.at`: `ConnectionController` (idempotent `start`, `stop`, `reconnect`, `setNetworkAvailable`, `backoffCap`/`backoffDelay`, offline-before-retry with `retryDelay` created before `emitState('disconnected')`, attempt-1 backoff sleep when `!immediate`, `waitForReady` warn+timeout+abort, one-shot `reportReady`, `sourceLost` race, deduplicated `emitState`, exception-isolated `callSink`, `manualAttempt` reset).
- [x] `client/index.at`: `client_inject` (`[]`), `install_connection`, `apply`, `watchBrowserNetwork`, `ConnectionHandle` (`interactions`, `openWebSocket`, `isLoopback`, `generation`/`state` snapshot+subscribe stores with listener isolation, `rpc`, `reconnect`, `registerGenerationSource`, `start` single-owner/missing-source guards, `stop` store reset, `ctx.provide('connection', handle)`).
- [x] All 6 symbol maps under `upstream/maps/packages/client/connection/src/client/*.toml` (`auto-musk.symbol-map/v1`) and `[leaves."232"]` in `upstream/dsh.lock` (`scc_deferred_sources = []`).
- [x] `check-source 232` PASS (`manifests=397 vendor=9 symbols=10`).
- [x] `compare 232` PASS (`vitest=64/64 auto_cases=4 traces=4 bin_sha256=5051d4c0f7b63067`, strict TS type probe).
- [x] Independent read-only review `VERDICT: PASS` (`blocking_findings: 0`, Round 1, `41b12672-b991-407e-aa97-cd5fac064fd3`).
- [x] Full `unittest` `4/4 OK` (`Ran 4 tests in 2256.734s`, 8/8 mutations strictly killed by `"TS vs Auto divergence"`).
