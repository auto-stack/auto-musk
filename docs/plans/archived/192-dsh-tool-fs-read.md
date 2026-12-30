# PLAN-192: Port `@deepseek-ai/dsh-tool-fs` Slice 2/4 (10/21 files)

- **Status**: `archived` (`VERDICT: PASS`)
- **Package**: `@deepseek-ai/dsh-tool-fs` (Slice 2/4: 10/21 files; remaining 11 deferred to `PLAN-193`～`194`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Worktree**: `D:/autostack/.wt/musk-192/auto-musk` (`plan-192-dev`)
- **Depends On**: `PLAN-027`, `PLAN-036`, `PLAN-048`, `PLAN-057`, `PLAN-058`, `PLAN-066`, `PLAN-073`, `PLAN-094`, `PLAN-191`

## Scope

`read-render.ts` (`read_render.at`), `read-image.ts` (`read_image.at`), `read.ts` (`read.at`).

## Acceptance & Verification

- `check-source 192`: `PASS` (`manifests=397 vendor=9 symbols=16`)
- `compare 192` (`6e77df9`): `PASS` (Windows Vitest `read-render.spec.ts` + `read-image.spec.ts` `93/93`, `auto_cases=3`, `traces=6`, `bin_sha256=6705b76e9807df49`)
- `tests.test_dsh_192_tool_fs_read` (`6e77df9`, `task-48879`): `4/4 OK` (`1660.120s`, 5/5 unique mutations killed by `"TS vs Auto divergence"`)
- Zero `.rs`, LF-only, zero forbidden tokens, zero `.pyc`.
- Independent read-only review Round-2 against `9c2670d3bce5275e0d1610272958121af87787bb` -> **`VERDICT: PASS`** ([review](../../reviews/192-dsh-tool-fs-read.md)).
