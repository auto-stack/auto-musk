# Independent Review: PLAN-229 (`@deepseek-ai/dsh-api-remotes` Host BFF, 3/4 Files)

- **Reviewer**: Independent read-only subagent (`5b2d3e7f-bc83-4f8a-a1e0-35ce0742cf68`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb`
- **Final Verdict**: `VERDICT: PASS` (`blocking_findings: 0`, Round 1)

## Verification Summary
- **Allowlist parity**: All 31 entries in `packages/api/remotes/src/remote_events.at` match upstream `remote-events.ts` in exact order — 29 `emit`, 2 `waterfall` (`approval/request`, `user-questions/request`), 5 `resources: { session }` entries (`api-session/added` reads `summary.sessionId`, the other 4 return the first arg); outer array, entries, and `resources` objects are frozen and singleton-cached.
- **Core semantics (`index.at` vs `index.ts`)**: `remotes_inject()`, `apply(ctx)` via `ctx.effect`, O(1) head-indexed FIFO `RemoteEventQueue` with microtask `ar_q_wake` and lazy `started` `AsyncGenerator` semantics, `Symbol.asyncIterator` returning `this`, idempotent `ar_iter_cleanup`, `ar_assert_json_args`, `ar_forward_waterfall`, and scoped `carrier_key_of(this_arg)` validation all align with upstream.
- **Blob hashes, maps & diffs**: All 5 upstream blob hashes (`package.json`, `types.ts`, `remote-events.ts`, `index.ts`, `remote-events.host.spec.ts`) verified against `upstream/dsh.lock` and `upstream/maps/packages/api/remotes/src/*.toml`. `scc_deferred_sources = ["packages/api/remotes/src/client/index.ts"]` is exact. `index.toml` `[gaps]` documents the `node:os.homedir` seam (`set_homedir_provider` / `reset_homedir_provider`) and deferred `src/client/index.ts` (30 `/remote` client bundles).
- **Purity & hygiene**: Zero `.rs` files in `packages/api/remotes`, zero `extern "C"` / `use.rs` / `prop_own_value` / FFI markers, zero CRLF across all 13 checked files, `wt-guard.ps1` clean.
- **Mutations (`tests/test_dsh_229_api_remotes.py`)**: All 8 mutation anchors verified unique (`count == 1`) and strictly killable by `"TS vs Auto divergence"`.

## Non-Blocking Notes (acceptable)
- `packages/api/remotes/src/index.at:446-457` — Calling `iter.return()` or `iter.throw(err)` before the first `iter.next()` skips `ar_iter_cleanup` (matching lazy `async *iterate()`), but does not mark the iterator `closed` when `!started`.
- `packages/api/remotes/src/index.at:425-429` — Concurrent `iter.next()` calls while already awaiting a push overwrite `q.waiter` rather than queueing waiters (safe for single-consumer pull loops).
- `packages/api/remotes/src/index.at:378` — Scoped mismatch error interpolates `"\"" + event + "\""` instead of `JSON.stringify(event)` (identical for all 31 ASCII allowlisted event names).
- `packages/api/remotes/src/remote_events.at:25-27` — `summary_session_id` reader returns `undefined` on `null`/`undefined` input whereas upstream `summary.sessionId` throws `TypeError`.
- `tools/dsh/probes/dsh-api-remotes.ts:183-194` & `packages/api/remotes/tests/dsh_api_remotes.spec.at:495-530` — Probes test `iter.return()` before first `next()` and `NaN` for `assertJsonArgs` (upstream spec uses `1n` BigInt), and omit `iter.return()`/`iter.throw()` after first `next()` or `next()` after early `return()`/`throw()`.
