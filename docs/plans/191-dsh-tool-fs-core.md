# PLAN-191: Port `@deepseek-ai/dsh-tool-fs` Slice 1/4 (7/21 files)

- **Status**: `in_progress`
- **Package**: `@deepseek-ai/dsh-tool-fs` (Slice 1/4: 7/21 files; remaining 14 deferred to `PLAN-192`～`194`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Worktree**: `D:/autostack/.wt/musk-191/auto-musk` (`plan-191-dev`)
- **Depends On**: `PLAN-002`, `PLAN-027`, `PLAN-057`, `PLAN-058`, `PLAN-065`, `PLAN-066`, `PLAN-067`, `PLAN-069`

## Scope

`error.ts`, `image-error.ts`, `mutation-result.ts`, `session-cwd.ts`, `read-target.ts`, `diff.ts`, `sandbox.ts`.

## Acceptance & Verification

- `check-source 191` -> `PASS`
- `compare 191` -> `PASS` (Windows Vitest `error.spec.ts` + `diff.spec.ts`, `auto_cases=3`, `traces=6`)
- `tests.test_dsh_191_tool_fs_core` -> `4/4 OK` (5/5 unique mutations killed by `"TS vs Auto divergence"`)
- Zero `.rs`, LF-only, zero forbidden tokens.
- Independent read-only review against `9c2670d3bce5275e0d1610272958121af87787bb` -> pending.
