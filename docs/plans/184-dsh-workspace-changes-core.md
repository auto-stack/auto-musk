# PLAN-184: Port `@deepseek-ai/dsh-workspace-changes` Slice 1/2 (core helpers)

- **Status**: `in_progress`
- **Package**: `@deepseek-ai/dsh-workspace-changes` (Slice 1/2: 6/8 source files; `recorder.ts` + `index.ts` deferred to `PLAN-185`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Worktree**: `D:/autostack/.wt/musk-184/auto-musk` (`plan-184-dev`)
- **Depends On**: `PLAN-052` (`@deepseek-ai/dsh-session`), `PLAN-082` (`@deepseek-ai/dsh-subprocess`)

## Scope

| Upstream Source | Blob | Target | Map |
| :--- | :--- | :--- | :--- |
| `packages/deliverables/workspace-changes/src/types.ts` | `8e4838148063f4ef4800fa2e55d3d44536e4ce91` | `src/types.at` | `types.toml` |
| `packages/deliverables/workspace-changes/src/paths.ts` | `306f5bbe61efa697cfe8900c32fd91cda77b4658` | `src/paths.at` | `paths.toml` |
| `packages/deliverables/workspace-changes/src/numstat.ts` | `7021a810aa3be6bb904ef2e3ee0ab0a4767b9bcd` | `src/numstat.at` | `numstat.toml` |
| `packages/deliverables/workspace-changes/src/compare.ts` | `8600e2f01df805878469c74374c4782cb992da24` | `src/compare.at` | `compare.toml` |
| `packages/deliverables/workspace-changes/src/capture.ts` | `d3ee2dda5dd2a80c6f566281985ccb7837766693` | `src/capture.at` | `capture.toml` |
| `packages/deliverables/workspace-changes/src/git.ts` | `3766a2f082d9a88c072e0d1d767bd138771a5e32` | `src/git.at` | `git.toml` |

Deferred to `PLAN-185`: `src/recorder.ts`, `src/index.ts` (and `tests/git.spec.ts`, which imports `TurnRecorder`).

## Acceptance & Verification

- `python -B tools/dsh/verify.py check-source 184 --repo D:/github/deepseek-harness` -> `PASS`
- `python -B tools/dsh/verify.py compare 184 --repo D:/github/deepseek-harness` -> `PASS` (`auto_cases=3`, `traces=6`)
- `python -B -m unittest tests.test_dsh_184_workspace_changes_core -v` -> `4/4 OK` (5/5 mutations killed by `"TS vs Auto divergence"`)
- Zero `.rs` files in `packages/deliverables/workspace-changes/`, LF-only, zero forbidden tokens.
- Independent read-only review against `9c2670d3bce5275e0d1610272958121af87787bb` -> `VERDICT: PASS`.

## Recorded Notes

- `paths.at`: pure-Auto host seam (`set_wc_fs_host` / `get_wc_fs_host` / `reset_wc_fs_host`).
- `compare.at`: pure-Auto Myers O((N+M)D) line diff with `CONTEXT_LINES = 3` and `MAX_WORK_PER_MS = 4000` work budget.
- `capture.at`: pure-Auto FIPS 180-4 SHA-1 using u16 `(hi, lo)` pairs and `BINARY_PROBE_BYTES = 8000`.
- `git.at`: `GitRunner` + `locate_git_workspace`, `snapshot_tree`, `tree_blob`, `blob_text`, `diff_trees`, `gitlink_paths`, `ignored_paths`.
- Windows Vitest gating (`vitest_exclude_names` on `win32` only; `12/1/13` on `win32`, `13/0/13` off-`win32`):
  - `canonicalPath resolves a missing file through the nearest existing ancestor, so its spelling is stable before and after creation` — `Error: EPERM: operation not permitted, symlink ...` (`paths.spec.ts:53:5`).
