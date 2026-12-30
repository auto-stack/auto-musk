# PLAN-184 Independent Review: `@deepseek-ai/dsh-workspace-changes` Slice 1/2

- **Plan**: [184-dsh-workspace-changes-core.md](../plans/archived/184-dsh-workspace-changes-core.md)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Reviewed Commits**: `0a207c0` (Round 1 -> `BLOCK`), `574925b` (Round 2 -> `PASS`)
- **Final Verdict**: **`PASS`** (0 blocking)

## Round 1 (`0a207c0`) — `BLOCK`

- All 6 upstream blobs, `package.json`, `paths.spec.ts`, and import lists matched `upstream/dsh.lock` verbatim.
- `[leaves."184"]` and `PLAN_SPECS["184"]` placed strictly before `"201"`.
- Purity verified: 0 `.rs` files in `packages/deliverables/workspace-changes/`, LF-only, 0 forbidden tokens, 0 Desktop-owned files touched.
- **BLOCKING #1**: `packages/deliverables/workspace-changes/src/compare.at:74-110` — `cmp_myers_ops` read `v.get(1)` out-of-bounds on a 1-element `List<int>` when both inputs were empty (`n == 0 && m == 0`, e.g., `compare_text(null, null, 100)`).
- **Non-blocking notes**: `capture.toml` `[gaps]` text (`536 MB` -> `< 256 MiB`, mention `readBytes(offset, len)`), `git.at` (`gt_parse_ls_tree_blob` regex checks & deduplicating `gitlink_paths`/`ignored_paths`), `paths.at` (dead `_wp_unused_reject`, `wp_resolve` normalization).

## Round 2 (`574925b`) — `PASS`

1. **BLOCKING #1 resolved**: `compare.at:76-78` short-circuits `if n == 0 && m == 0 { return JsVal.of_array() }`; both `tools/dsh/probes/dsh-workspace-changes-core.ts` (`emptyPair`) and `packages/deliverables/workspace-changes/tests/dsh_workspace_changes_core.spec.at` (`empty_pair`) now verify `compareText(null, null, 100)`.
2. **Cleanups verified**: `capture.toml` `[gaps]` updated (`readBytes(offset, len)` and `< 256 MiB` signed 32-bit bound), `git.at` tightened (`gt_is_all_digits`, `gt_is_lower_hex`, `gt_push_unique`), `paths.at` dead helper removed.
3. **Evidence**: `compare 184` re-ran cleanly post-fix (`vitest=12/12`, `auto_cases=3`, `traces=6`, `bin_sha256=93642ca81b35ecef`).
4. **Remaining non-blocking notes**: `paths.at:238-243` (`wp_resolve` does not normalize `.`/`..` segments) and `git.toml` `[gaps]` noting deduplicated arrays instead of JS `Set`.
