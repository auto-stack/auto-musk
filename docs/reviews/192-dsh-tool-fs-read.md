# PLAN-192 Review — `@deepseek-ai/dsh-tool-fs` Slice 2/4 (10/21 files)

- **Reviewer**: Independent read-only subagent (`de0018b7-e0dd-4d80-b46b-1dfea5395bb9`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Round-1 Commit**: `e964df434f35e3ea747556869ae2e84c0d44ca0f` -> `VERDICT: BLOCK` (3 edge-case findings)
- **Round-2 Commit**: `6e77df9eae0eef67193a3444d34df6766c50bd3b` -> **`VERDICT: PASS`** (0 blocking findings)

## Round-1 Blocking Findings Resolved in `6e77df9`

1. `packages/fs/tool-fs/src/read_image.at` (`after_bytes`): wrapped `saveImage` call in `try/catch` routing synchronous throws through `ri_save_failure(take_thrown_val(m), ...)`.
2. `packages/fs/tool-fs/src/read_render.at` (`read_meta_from_meta`): tightened `lang` checks from `!is_nullable` to `lang.tag() != TAG_UNDEFINED` so `lang: null` returns `undefined`.
3. `packages/fs/tool-fs/src/read.at` (`parse_read_args`): tightened `offset`/`limit` checks to `.tag() != TAG_UNDEFINED` so `null` throws `ToolArgsError`.

## Verified Checks

- Regression assertions (`metaNullLang`, `nullOffName`, `nullLimName`, `sync_throw.png`) added to both TS and Auto probes.
- `check-source 192`: `PASS` (`manifests=397 vendor=9 symbols=16`); `compare 192`: `PASS` (`vitest=93/93`, `auto_cases=3`, `traces=6`, `bin_sha256=6705b76e9807df49`).
- `tests.test_dsh_192_tool_fs_read` (`6e77df9`, `task-48879`): `4/4 OK` (`1660.120s`, 5/5 unique mutations killed).
- Purity: LF-only, zero `.rs` in `packages/fs/tool-fs/`, zero forbidden tokens, zero `.pyc`, zero unguarded `.as_*()` calls.

## Non-Blocking Notes

- Direct callers of `assert_image_capable_route` / `rr_pump_next` sync throws, non-`.next()` iterables in `build_window`, cross-chunk split surrogate pairs in `rr_append_buf`, ASCII trim subset, Windows `C:.png` edge case, `presentCall` non-integer `limit: 0.5`, `i32::MAX` cap on integer floats, and `is_nullable` on `ImageReadValue`'s `name`/`originalDimensions`.
