# PLAN-191 Delivery Report — `@deepseek-ai/dsh-tool-fs` Slice 1/4 (7/21 files)

- **Package**: `@deepseek-ai/dsh-tool-fs` (Slice 1/4: `error.ts`, `image-error.ts`, `mutation-result.ts`, `session-cwd.ts`, `read-target.ts`, `diff.ts`, `sandbox.ts`; 14 remaining files deferred to `PLAN-192`～`194`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Branch Commits**: `b599133 -> a0e04ea`, `a300e3e -> 35abfd5` (verified `git range-diff` equivalent after rebase onto `6aa23d3`)
- **Review Verdict**: `VERDICT: PASS` ([review](../reviews/191-dsh-tool-fs-core.md))

## Verification Results

- `check-source 191`: `PASS` (`manifests=397 vendor=9 symbols=12`)
- `compare 191` (`a300e3e`): `PASS` (`vitest=16/16` on Windows across `error.spec.ts` and `diff.spec.ts`; `auto_cases=3`, `traces=7`, `bin_sha256=1cb6cc35dd9c79b7`)
- `tests.test_dsh_191_tool_fs_core` (`b599133`, `task-48633`): `4/4 OK` (`1570.836s`, 5/5 unique mutations killed by `"TS vs Auto divergence"`)
- Purity: zero `.rs` files in `packages/fs/tool-fs/`, LF-only, zero forbidden tokens, zero `.pyc` tracked.

## Disclosed Gaps

- `diff.toml`: trailing LF handling matches probe cases; see `upstream/maps/packages/fs/tool-fs/src/diff.toml`.
- `image_error.at`: sets `__is_harness_error` flag directly without chaining `dsh_llm`'s `js_harness_error_proto()` (not a direct package dep).
