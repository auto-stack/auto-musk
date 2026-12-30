# PLAN-193: Port `@deepseek-ai/dsh-tool-fs` Slice 3/4 (18/21 files)

- **Status**: `in_progress`
- **Package**: `@deepseek-ai/dsh-tool-fs` (Slice 3/4: 18/21 files; remaining 3 deferred to `PLAN-194`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Worktree**: `D:/autostack/.wt/musk-193/auto-musk` (`plan-193-dev`)
- **Depends On**: `PLAN-027`, `PLAN-036`, `PLAN-048`, `PLAN-057`, `PLAN-058`, `PLAN-062`, `PLAN-066`, `PLAN-191`, `PLAN-192`

## Scope

`patch/{types,plan,preflight,execute,index}.ts`, `apply-patch-output.ts`, `apply-patch-presentation.ts`, `apply-patch.ts`.

## Acceptance & Verification

- `check-source 193` -> pending
- `compare 193` -> pending (Windows Vitest `patch/{resolution,preflight,commit,success}.spec.ts`, `apply-patch-presentation.spec.ts`, `apply-patch.spec.ts`)
- `tests.test_dsh_193_tool_fs_patch` -> pending (5/5 unique mutations killed by `"TS vs Auto divergence"`)
- Zero `.rs`, LF-only, zero forbidden tokens, zero `.pyc`.
- Independent read-only review against `9c2670d3bce5275e0d1610272958121af87787bb` -> pending.
