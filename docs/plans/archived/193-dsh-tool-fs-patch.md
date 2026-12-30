# PLAN-193: Port `@deepseek-ai/dsh-tool-fs` Slice 3/4 (18/21 files)

- **Status**: `archived` (`VERDICT: PASS`)
- **Package**: `@deepseek-ai/dsh-tool-fs` (Slice 3/4: 18/21 files; remaining 3 deferred to `PLAN-194`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Worktree**: `D:/autostack/.wt/musk-193/auto-musk` (`plan-193-dev`)
- **Depends On**: `PLAN-027`, `PLAN-036`, `PLAN-048`, `PLAN-057`, `PLAN-058`, `PLAN-062`, `PLAN-066`, `PLAN-191`, `PLAN-192`

## Scope

`patch/{types,plan,preflight,execute,index}.ts`, `apply-patch-output.ts`, `apply-patch-presentation.ts`, `apply-patch.ts`.

## Acceptance & Verification

- `check-source 193`: `PASS` (`manifests=397 vendor=9 symbols=19`)
- `compare 193` (`f6ac011`): `PASS` (Windows Vitest `76/76`, `pending=6`, `total=82` — 5 upstream symlink/chmod skips + 1 temp-dir-sensitive `commit.spec.ts` entry excluded via `vitest_exclude_names`; `auto_cases=3`, `traces=6`, `bin_sha256=fd18b4ca0356d447`)
- `tests.test_dsh_193_tool_fs_patch` (`f6ac011`, `task-49020`): `4/4 OK` (`1465.652s`, 5/5 unique mutations killed by `"TS vs Auto divergence"`)
- Zero `.rs`, LF-only, zero forbidden tokens, zero `.pyc`.
- Independent read-only review Round-2 against `9c2670d3bce5275e0d1610272958121af87787bb` -> **`VERDICT: PASS`** ([review](../../reviews/193-dsh-tool-fs-patch.md)).
