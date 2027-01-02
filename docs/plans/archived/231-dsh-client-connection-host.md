# PLAN-231: `@deepseek-ai/dsh-client-connection` Batch 2 (**Host 3/18 Files, Cumulative 12/18**)

- **Status**: Completed & Archived
- **Scope**: Port 3/18 Host files of `@deepseek-ai/dsh-client-connection` in pure Auto: `http-bridge.ts`, `rpc-host.ts`, and `index.ts` (closing Host 12/18). Remaining 6 Client files (`src/client/{api,connection,index,random-uuid,rpc,socket}.ts`) are deferred in `scc_deferred_sources` for `PLAN-232`.
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Depends On**: `230` (and its prerequisites `010`, `022`, `027`, `043`, `044`, `080`)

## Acceptance Criteria
- [x] Pure Auto implementation (`packages/client/connection/src/{http_bridge,rpc_host,index}.at`, `tests/dsh_client_connection_host.spec.at`), zero `.rs`, zero FFI/CRLF/forbidden tokens (`extern "C"`, `use.rs`, `prop_own_value`).
- [x] `http_bridge.at`: `DEFAULT_MAX_REQUEST_BODY_BYTES = 314572800`, Fetch-shaped helpers (`make_fetch_headers`, `make_fetch_response`, `make_fetch_request`, `make_json_response`, `make_text_response`), `bridge` (buffered 413 declared & streamed overflow, unread streaming `connection: close` + `destroy()`, `drain`/`close` backpressure wait, abort drain-without-write).
- [x] `rpc_host.at`: `HostConnectionService` (`create_proxy` + `RhProxyHandler` implementing full `JsProxyHandler` spec, `Service.construct` providing the proxy once, `rpc`/`fetch`/`createPeer`/`authorizeIndex` scoped to `this.ctx` while `admit`/`isTrusted`/`publishPeer`/`authorizeConnect` stay on `this._owner`), channel & interceptor validation, `rpcFetchHandler` (404/415/400/bad-request/method-mismatch/500 with `rh_error_string`, JSON stripping `attachments`, multipart `_formData`), owner-only exact Fetch routes, `admitConnection` (409 dup socket, idempotent `release`), `authorizeConnect`, `authorizeIndex`, `authenticatedUrl`, `createSharedFetchHandler`.
- [x] `index.at`: `PLUGIN_NAME`, `connection_inject`, `config_schema`, `assert_image_body_capacity`, `apply` (`trustedHosts` validation, upfront + `webServer`/`attachments` inject image capacity checks, `webserver/index-inject` `__DSH_CONNECTION_RECOVERY__`, `/api` prefix route with `connection/request` waterfall, `/connect` exact route).
- [x] Symbol maps under `upstream/maps/packages/client/connection/src/{http-bridge,rpc-host,index}.toml` with `[gaps]` documenting `node_http_stream`, `form_data_multipart`, and `deferred_client`.
- [x] `upstream/dsh.lock` `[leaves."231"]` with exact blob hashes and exact 6 remaining `src/client/*.ts` in `scc_deferred_sources`.
- [x] `check-source 231` PASS (`manifests=397 vendor=9 symbols=7`).
- [x] `compare 231` PASS (`vitest=85/85 auto_cases=4 traces=4 bin_sha256=9e17fdda70a7c6b8`, strict TS type probe, serialized Vitest workers + 60s timeout).
- [x] Independent read-only review `VERDICT: PASS` (`blocking_findings: 0`, Round 2, `1c2265b2-fa76-4fef-a715-9b5aac0a2c87`).
- [x] Full `unittest` `4/4 OK` (`Ran 4 tests in 2232.896s`, 8/8 mutations strictly killed by `"TS vs Auto divergence"`).
