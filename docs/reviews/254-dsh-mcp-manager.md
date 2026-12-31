# Review — PLAN-254 (`@deepseek-ai/dsh-mcp-manager`)

- **Worktree**: `D:/autostack/.wt/musk-254/auto-musk` (`plan-254-dev`)
- **Commits Reviewed**: `c7869ab6291a33d27725da0bee66807880eee1b7` (Round 1) -> `ece0beb290c31c466c4ce378ac298834f4b9fff0` (Round 2)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`), read strictly via `git show` / `git ls-tree`
- **Reviewer**: Read-only `research` subagent (`acc56001-ca0f-46cb-8886-c17bb2a577e9`)

## Round 1 Verdict: `BLOCK` (6 undocumented parity defects)
1. `register()` mutated `registrations` directly instead of wrapping in `ctx.effect(..., 'mcpManager.register()')`.
2. `restart()` omitted incomplete-cleanup guard (`rec.failure !== undefined`) and `!entry.enabled` `disabled` status reset.
3. `probe()` did not track/abort per-probe `AbortController` instances or wrap synchronous `probe_server` throws into a rejected promise.
4. `mcp_server_manager_create` did not hook `ctx.fiber` teardown to `mm_stop`.
5. Missing strict `transport` enum validation (`stdio` / `streamable-http`) and default materialization on configured entries (`mm_resolve_entry`).
6. Mutation tests only mutated error strings; probe/spec coverage missed `register()` + disposer and `dispose()`/`stopped` guards; unused imports (`MAX_TIMER_DELAY_MS`, `connection_status_of`).

## Round 2 Verdict: `PASS` (0 blockers)
All 6 blockers verified fixed in `git diff c7869ab..ece0beb`:
- `register()` wrapped in `ctx.effect(..., "mcpManager.register()")` (`index.at:530-564`).
- `restart()` enforces `rec.failure !== undefined` and sets `{ state: "disabled" }` when `!entry.enabled` (`index.at:601-613`).
- `probe()` tracks/links/removes per-probe `AbortController`, wraps `probe_server` throws into rejected promises, and aborts active probes in `mm_stop()` (`index.at:308-352, 647-712`).
- `mcp_server_manager_create` registers `ctx.effect(..., "mcpManager.lifecycle")` after `validate_entries(...)`; TS probe `case_3` mounts via `ctx3.plugin(McpServerManager, ...)` + `mgrFiber.dispose()` (`index.at:782-790`, `dsh-mcp-manager.ts:67-96`, `dsh_mcp_manager.spec.at:212-235`).
- `validate_entries` rejects invalid `transport`; `mm_read_servers` runs `mm_resolve_entry(..., false)`; unused imports removed (`js_strict_equal` used in `mm_remove_probe`).
- `tests/test_dsh_254_mcp_manager.py` upgraded to 5 logic/branch/state mutations (`skip_name_char_rejection`, `invert_enabled_branch_in_list`, `skip_register_insert`, `skip_stop_flag_on_dispose`, `skip_http_url_guard`), all 5/5 killed with `TS vs Auto divergence`.

## Non-Blocking Residual Notes
- `index.at:661-666`: `ext_sig.addEventListener("abort", ...)` does not pass `{ once: true }` or detach the listener in `after_probe`/`after_probe_err`.
- Probe/Auto spec do not yet directly exercise `restart()`/`probe()` on a cleanup-failed entry, template/reconnect errors, or invalid `transport` (implemented in code).
- `[gaps].remote_watch_reconcile` covers Loader `volatile-update`, `@Remote watch` stream, and child Fiber orchestration.
