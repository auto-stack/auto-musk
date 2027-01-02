# Independent Review: PLAN-230 (`@deepseek-ai/dsh-client-connection` Batch 1, 9/18 Files)

- **Reviewer**: Independent read-only subagent (`9d9e9e0d-9e83-4135-af05-fb470776d15b`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb`
- **Final Verdict**: `VERDICT: PASS` (`blocking_findings: 0`, Round 2)

## Round 1 (`NEEDS_FIX`, `blocking_findings: 1`)
- **Blocking**: `packages/client/connection/src/browser_auth.at:1252,1316` resolved `req.url` with `parse_http_url("http://dsh.invalid" + url_s)` instead of base-URL resolution, breaking full absolute URLs (such as upstream `browser-auth.host.spec.ts:120` calling `authorizeConnect` with `auth.authenticatedUrl(...)`).
- **Fix**: Added `ba_starts_with_ci` + `ba_resolve_req_url` handling empty/whitespace, case-insensitive `http://` / `https://`, protocol-relative `//`, root-relative `/`, and other relative URLs with safe closed-fail fallback `{ pathname: "", search: "" }`. Updated both `authorizeIndex` and `authorizeConnect`, and updated `case_4` in both probes to pass a full absolute URL to `authorizeConnect`.

## Round 2 (`PASS`, `blocking_findings: 0`)
- Verified `ba_starts_with_ci` + `ba_resolve_req_url`, both `authorizeIndex` and `authorizeConnect` call sites, and dual-side absolute-URL probe coverage.
- Verified all upstream blob hashes (`package.json`, 9 source files, 5 test files), exact 9 `scc_deferred_sources`, accurate `[gaps]`, zero `.rs` files, zero forbidden markers, zero CRLF, `wt-guard.ps1` clean, strictly additive `tools/dsh/verify.py` (+65/-0) and `upstream/dsh.lock` (+104/-0), all 64 SHA-256 `K` constants + 8 `H` values, `ba_to_utc_string`, `rc_max_value()`, `art_parse_ipv6`, `i64` overflow guard, and all 8 unique mutation anchors.

## Non-Blocking Notes (acceptable)
- `packages/client/connection/src/browser_auth.at:1233` — `authenticatedUrl` drops any `#fragment`; `ba_query_all`/`ba_query_set` split on `&`/`=` without `URLSearchParams` percent-decoding / `+` handling.
- `packages/client/connection/src/browser_auth.at:1190` — `ba_build_instance` rejects fractional and negative `maxAgeDays`.
- `packages/client/connection/src/rpc.at:176-187` — `rpc_is_error_like` duck-types string `message` + `name`/`stack` rather than `instanceof Error`.
- `packages/client/connection/src/api_request_trust.at:497-508` — `art_header` duck-types `headers.get` as a function rather than `instanceof Headers`.
- `packages/client/connection/src/rpc_schema.at:31-42` — unused helper `rs_has_own`.
- `ba_resolve_req_url` does not special-case backslash-prefixed relative paths.
