# PLAN-188 Review — `@deepseek-ai/dsh-terminal-bash` Slice 2/2

- **Reviewer**: Independent read-only subagent (`42fa23d0-db09-4c8a-81ad-d65c00f4a8f2`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Reviewed Commit**: `d534f933b8ce9df885437deeb9acf6122e31bdb5` (Round 1 at `697135169b0743ace015712ec016a657b59dd166`)
- **Verdict**: `VERDICT: PASS` (0 blocking findings)

## Round 1 -> Round 2 Resolution

Round 1 flagged three blocking items, all resolved in `d534f933b8ce9df885437deeb9acf6122e31bdb5`:
1. `session.at`: `on_cancel_op` awaits `activeWrite` before calling `ss_sess_signal_interrupt`; `on_interrupt_done` resumes polling (`ss_sess_schedule_poll(..., 0)`) when unsettled and not closing; `interrupting === op` guards added in `ss_sess_try_poll_settle`, `on_fg_ready`, and `on_poll_tick`; `on_write_done` schedules the initial poll with `pollIntervalMs`; `acceptsStdinWait` compares numeric `pgid` values across `TAG_INT`/`TAG_FLOAT`; callback-boundary `.as_str()`/`.as_bool()` reads guarded with `ss_str_or`/`ss_is_true`.
2. `index.at`: `tb_spawn_after_argv` passes `spec.signal` as the 2nd argument to `workingDirectory.ensure(spec.owner, spec.signal)`; `tb_fence_dispatch` and other external `JsVal` reads guarded with `tb_str_or`/`tb_num_or`.
3. `docs/plans/188-dsh-terminal-bash.md`: removed premature `VERDICT: PASS` until Round 2 passed.

## Non-Blocking Notes

- `session.at`: `on_cancel_write_failed` clears `interrupting` without checking `active.settled`, relying on `on_write_err` for settled-slot cleanup.
- `session.at`: `on_term_end` skips `decoder.decode()` flush before `sanitizer.flush()`; `on_init_err` skips `signal?.throwIfAborted()`.
- `upstream/dsh.lock`: `expected_static_imports` includes `"${currentMode}"` and duplicate `"./config.ts"` matching `verify.py`'s regex extraction.
