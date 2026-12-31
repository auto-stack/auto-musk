# PLAN-197 Independent Review — `@deepseek-ai/dsh-sandbox-windows-acl` Slice 2/2

- **Reviewer**: Independent read-only `research` subagent (`f1f781b4-f865-4c0e-bc3e-3d475ab5f87e`)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Reviewed Commits**: `2179988` (Round 1 `BLOCK`) → `e459d00` (Round 2 `VERDICT: PASS`)

## Findings & Resolution
- **Round 1 Blocking #1 (`src/runner.at:387`)**: `after_wait` only checked `ec.tag() == TAG_INT`, which would coerce high-bit uint32 NTSTATUS exit codes (e.g. `0xC0000005` / `3221225477`) represented as floats to `0`. Fixed in `e459d00` to accept `TAG_INT || JsVal.of_float(0.0d).tag()`.
- **Round 1 Blocking #2 (`src/index.at:397-416`)**: `wait_inherit` threw synchronously on `wait_for_exit` / `CloseHandle` errors instead of returning a rejected Promise. Fixed in `e459d00` via `try/catch` returning `promise_reject(err_wi)`.
- **Minor cleanup (`src/acl_skill.at`)**: Empty frontmatter (`close_pos <= start`) now rejected with `"has no YAML frontmatter"`, and `effect_dispose` runs `cleanup_fn` even when `unreg` throws.

## Round-2 Verdict
`VERDICT: PASS` (0 blocking findings; pure Auto, zero `.rs`, zero CRLF, zero forbidden tokens; strictly ordered between `"196"` and `"201"`).
