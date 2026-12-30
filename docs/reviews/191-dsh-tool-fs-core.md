# PLAN-191 Review — `@deepseek-ai/dsh-tool-fs` Slice 1/4 (7/21 files)

- **Reviewer**: Independent read-only subagent (`be66080d-25af-461f-b568-0ea7a7aea5fd`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Round-1 Commit**: `b5991338aff30041a5a071d649a9962fb90fc60f` (rebased -> `a0e04ea`) -> `VERDICT: BLOCK` (2 findings in `sandbox.at`)
- **Round-2 Commit**: `a300e3e5f483d0c80380b80c753664d446cd4535` (rebased -> `35abfd5`, `git range-diff` equivalent) -> **`VERDICT: PASS`** (0 blocking findings)

## Round-1 Blocking Findings Resolved in `a300e3e`

1. `packages/fs/tool-fs/src/sandbox.at:133-136`: guarded standing mode comparison with `standing_mode.tag() == TAG_STR && standing_mode.as_str() == sp.as_str()` so `sandbox_permissions: ""` no longer falsely matches `undefined`.
2. `packages/fs/tool-fs/src/sandbox.at:6,12,141-145,152`: wrapped `validate_escalation_args(...)` in `try/catch` returning `promise_reject(take_thrown_val(m))` and changed the `modes.arr_len() == 0` branch to return `promise_reject(create_tool_args_error(errs))` instead of throwing synchronously; removed unused `throw_js_val`.

## Verified Checks

- Regression step 3 added to `tools/dsh/probes/dsh-tool-fs-core.ts`, `packages/fs/tool-fs/tests/dsh_tool_fs_core.spec.at`, and `tools/dsh/verify.py` (`expected_case_steps` updated to `(1, 2, 3)`), verifying both `resolvePolicy` rejection paths.
- `check-source 191`: `PASS` (`manifests=397 vendor=9 symbols=12`); `compare 191`: `PASS` (`vitest=16/16`, `auto_cases=3`, `traces=7`, `bin_sha256=1cb6cc35dd9c79b7`).
- Purity: LF-only, zero `.rs` in `packages/fs/tool-fs/`, zero forbidden tokens, zero `.pyc`, zero unguarded `.as_bool()`/`.as_str()`/`.as_int()`, 5/5 unique mutation anchors.

## Non-Blocking Notes

- `image_error.at` does not chain `js_harness_error_proto()` (lives in `dsh_llm`, not a direct dep).
- `is_nullable` vs strict `=== undefined`, and `diff.at` trailing LF handling documented in `diff.toml` `[gaps]`.
- Full `tests.test_dsh_191_tool_fs_core` (`4/4 OK`, `1570.836s`, 5/5 mutations killed) ran on `b599133`; `a300e3e` was re-verified with `check-source 191` + `compare 191` (`PASS`) and post-merge `3/3` runs on `main`.
