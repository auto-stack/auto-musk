# Review — PLAN-256 (`@deepseek-ai/dsh-subprocess-local` Slice 1/2)

- **Worktree**: `D:/autostack/.wt/musk-256/auto-musk` (`plan-256-dev`)
- **Commits Reviewed**: `e4fb4fa` (Round 1) -> `23427c7` (Round 2)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`), read strictly via `git show`
- **Reviewer**: Read-only `research` subagent (`067d14f3-e162-4c95-8026-fe399c3610c5`)

## Round 1 Verdict: `BLOCK` (3 defects)
1. `managed_owner.at:52-63,117`: `wait_with_abort` swallowed `pending` rejections by reusing the same resolve callback for both `on_ok` and `on_err`.
2. `output.at:243-256` & `output.toml`: `OutputCollector.finalize()` omitted and undocumented.
3. `output.at:183-188`: `OutputCollector.snapshot()` returned a live mutable array reference instead of an independent copy.

## Round 2 Verdict: `PASS` (0 blockers)
All 3 blockers (plus extra `group` alias on `windows_inspector.at:150`, `rp_is_absolute` `C:foo`, and `/launch-request.json` double-slash) verified resolved in `e4fb4fa..23427c7`:
- `managed_owner.at`: split `cleanup_listener_ok` / `cleanup_listener_err` (`promise_reject`), verified via `waitRejected`.
- `output.at` & `output.toml`: copied `snapshot()`, added `finalize()` (`{ text, truncated }`), updated `[gaps]`, verified via `snapImmutable`/`finText`/`finTruncated`.
- `runner_protocol.at`: fixed `rp_is_absolute` and root `startupErrorPath`.
- `windows_inspector.at`: removed extra `group` alias.

## Non-Blocking Notes
- Test `snapImmutable` with a non-overflowing `push()` after `snapshot()` to directly guard against reference leaks.
- Strict UTF-8 continuation checks in `oc_decode_utf8`, `exitCode` safe-int upper bound / `i32` width, `serialize_runner_error` plain-object/primitive formatting, `control_pipe` `null` vs `undefined`, `wait_with_abort` `null` vs `undefined`.
