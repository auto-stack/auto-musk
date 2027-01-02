# PLAN-230: `@deepseek-ai/dsh-client-connection` Batch 1 (**9/18 Files**: Core Protocol, Trust Fence, Browser Auth, Peer, Recovery Config & RPC Schema)

- **Status**: Completed & Archived
- **Scope**: Port 9/18 files of `@deepseek-ai/dsh-client-connection` in pure Auto: `api-path.ts`, `connect-protocol.ts`, `loopback-hostname.ts`, `rpc.ts`, `recovery-config.ts`, `rpc-schema.ts`, `peer.ts`, `api-request-trust.ts`, and `browser-auth.ts`. Remaining 9 files (`rpc-host.ts`, `http-bridge.ts`, `index.ts`, `client/{api,connection,index,random-uuid,rpc,socket}.ts`) are deferred in `scc_deferred_sources`.
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Depends On**: `010`, `022`, `027`, `043`, `044`, `080`

## Acceptance Criteria
- [x] Pure Auto implementation (`packages/client/connection/pac.at`, 9 `src/*.at` modules, `tests/dsh_client_connection_core.spec.at`), zero `.rs`, zero FFI/CRLF/forbidden tokens (`extern "C"`, `use.rs`, `prop_own_value`).
- [x] Pure Auto FIPS 180-4 SHA-256 (32 raw bytes), HMAC-SHA256, constant-time compare, canonical Base64URL, RFC-7231 `toUTCString()`, WHATWG special-scheme URL / IPv6 / IPv4 / port parser, and IEEE-754 `rc_max_value()` (`Number.MAX_VALUE`).
- [x] All 9 symbol maps under `upstream/maps/packages/client/connection/src/*.toml` with `[gaps]` documenting `node:crypto` / `Date.now` seams and deferred 9 files.
- [x] `upstream/dsh.lock` `[leaves."230"]` with exact blob hashes and exact 9 `scc_deferred_sources`.
- [x] `check-source 230` PASS (`manifests=397 vendor=9 symbols=20`).
- [x] `compare 230` PASS (`vitest=39/39 auto_cases=4 traces=4 bin_sha256=6a943959339ea684`, strict TS type probe with `exactOptionalPropertyTypes: true`).
- [x] Independent read-only review `VERDICT: PASS` (`blocking_findings: 0`, Round 2, `9d9e9e0d-9e83-4135-af05-fb470776d15b`).
- [x] Full `unittest` `4/4 OK` (`Ran 4 tests in 2117.088s`, 8/8 mutations strictly killed by `"TS vs Auto divergence"`).
