# Independent Review — PLAN-261 (`@deepseek-ai/dsh-skill-filesystem`)

- **Reviewer**: `PLAN-261 Independent Reviewer` (`a490fb34-2fe6-4eb3-bb64-07d5904f4eeb`)
- **Commits Reviewed**: `0ca7762` (Round-1: `BLOCK`) → `a9442c3` (Round-2: **`PASS`**)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Verdict**: **`VERDICT: PASS` (0 blockers)**

## Round-1 → Round-2 Resolution Summary
Two Round-1 findings (`mutationToolName` `host` guard and `execHosts`/`toolExecHosts`) were checked directly against pinned `9c2670d3` (`D:/github/deepseek-harness` working tree is ahead at `d87fa15e...`) and confirmed absent in `9c2670d3`; both were withdrawn.

All 7 genuine Round-1 items were fixed and independently verified in `a9442c3`:
1. **`config_schema()`** (`index.at:89-140`): all 12 upstream `Config` fields present with matching kinds and defaults (`dshHome`, `agentsHome`, `customSkillDirs`, `watchUsePolling`, `watchStabilityThresholdMs`, `watchPollIntervalMs`, `watchFollowSymlinks`, `bundledSkillDir` added).
2. **`SkillWatchManager` LRU tracking** (`index.at:823-928`, wired at `1018`, `1077-1097`): `sfs_retain_root`/`sfs_release_root` reference-count owners (`shared:<path>` / `project:<projectRoot>`), `sfs_observe_roots` maintains LRU `projectOrder` and evicts past `maxProjects` with `invalidate()`, and `sfsObserveMutation` filters `hp_resolve(path)` via `is_potential_skill_path` against `trackedRoots`.
3. **Frontmatter parsing** (`index.at:323-453`): empty/comment-only frontmatter (`!seen_key`) returns `undefined`; `sfs_parse_yaml_scalar` parses general signed integers via `sfs_parse_int_opt`.
4. **`sfs_resolve_watch_config`** (`index.at:263-265`): uses `is_nullable(...)` so `null` falls back to defaults (matching `??`).
5. **`bundledSkillDir`** (`index.at:1188-1194`): resolves any string (including `""`) and only falls back to `DSH_BUNDLED_SKILL_DIR` when `inc && is_nullable(bundled_v)`.
6. **`sfs_discover_root`** (`index.at:941-945`): deterministic directory entry sorting via `sfs_sort_entries` / `sfs_str_lt`.
7. **`[gaps]` accuracy** (`upstream/maps/packages/skill/skill-filesystem/src/index.toml`): explicitly documents `native_fs_and_chokidar`, `ctx_fs_and_abort_signals`, and updated `yaml_frontmatter_subset`.

## Purity & Scope
- Clean worktree; only `packages/skill/skill-filesystem/src/index.at` and `upstream/maps/packages/skill/skill-filesystem/src/index.toml` modified in `a9442c3`.
- Zero `.rs`, zero forbidden tokens (`use.rs`, `extern "C"`, `prop_own_value`), zero `pub use`, LF only.
- Mutation tests: 5/5 killed with strict `TS vs Auto divergence` (`Ran 4 tests in 1013.296s — OK`).

## Non-Blocking Note
- `sfsDispose` (`index.at:1073-1076`) sets `closing = true` (guarding `sfs_observe_roots` and `sfsObserveMutation`) without clearing `trackedRoots`/`projectOrder`/`projectPaths`; functionally harmless, only holds refs until GC.
