# Independent Review: PLAN-231 (`@deepseek-ai/dsh-client-connection` Batch 2, Host 3/18)

- **Reviewer**: `PLAN-231 Independent Reviewer` (`research` subagent, conversation `1c2265b2-fa76-4fef-a715-9b5aac0a2c87`)
- **Worktree**: `D:/autostack/.wt/musk-231/auto-musk` (`plan-231-dev`)
- **Frozen Upstream**: `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Compare Receipt**: `compare PASS plan=231 vitest=85/85 auto_cases=4 traces=4 bin_sha256=9e17fdda70a7c6b8` (`first_diff: null`)

## Round 1 — `VERDICT: FAIL` (`blocking_findings: 1`)
- **Verified**:
  - All 3 source blob hashes, `package.json`, and 4 Host spec blob hashes match git, `*.toml`, and `upstream/dsh.lock`.
  - `scc_deferred_sources` matches exact 6 remaining `src/client/*.ts` files.
  - Pure Auto, LF-only, zero `.rs`, zero `extern "C"` / `use.rs` / `prop_own_value`, zero junctions/symlinks, no sibling `PLAN-250+` files touched.
  - `http_bridge.at`, `index.at`, and all 8 mutation anchors in `tests/test_dsh_231_client_connection_host.py` verified clean and unique.
- **Blocking Finding #1**:
  - `packages/client/connection/src/rpc_host.at` `createPeer` (line 751) and `authorizeIndex` (line 804) read `_owner` instead of `ctx`, diverging from upstream `rpc-host.ts:134-137` and `rpc-host.ts:183-185` (would leak child-fiber `Peer` scopes and inspect host `webServer` protocol instead of caller context).
- **Resolution**:
  - Updated `createPeer` (`var owner_ctx = rh_gp(this_arg, "ctx")`) and `authorizeIndex` (`var owner = rh_gp(this_arg.share(), "ctx")`).
  - Verified `rh_is_trusted`, `rh_admit`, `rh_publish_peer`, `authorizeConnect`, and constructor init remain on `_owner`.
  - Re-ran `compare 231`: `compare PASS plan=231 vitest=85/85 auto_cases=4 traces=4 bin_sha256=9e17fdda70a7c6b8`.

## Round 2 — `VERDICT: PASS` (`blocking_findings: 0`)
- Verified both fixes in `packages/client/connection/src/rpc_host.at` lines 749 and 804.
- Verified remaining `_owner` sites match upstream verbatim.
- Verified LF-only purity, clean `git status`, and receipt `first_diff: null`.

## Non-Blocking Notes
- `rpc_host.at`: `rh_invalid_envelope_response` passes `[]` for `issues` because `rpc_schema.at` (`PLAN-230`) does not emit `error.issues` on `safeParse` failures.
- `http_bridge.at`: `hb_parse_content_length` accepts ASCII digits only; `hb_chunk_to_text` decodes UTF-8 per chunk; `url_href` omits URL fragments.
- Probe `case_3`: `apiCookieEmpty` is a hardcoded `true` stub from an unused first `authorizeConnect` call (the real cookie flow uses `cRes2`/`c_res`).
- `rpc_host.at`: `host_connection_service_create` pre-defines `name` and `sym_tracker()` on `svc` before `Service.construct(proxied, ...)` re-defines them (harmless).
