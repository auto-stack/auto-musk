# PLAN-194: Port `@deepseek-ai/dsh-tool-fs` Slice 4/4 (21/21 Complete Closure)

- **Status**: `in_progress`
- **Package**: `@deepseek-ai/dsh-tool-fs` (Slice 4/4: `write.ts`, `edit.ts`, `index.ts`; **21/21 complete package closure**, `scc_deferred_sources = []`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Worktree**: `D:/autostack/.wt/musk-194/auto-musk` (`plan-194-dev`)
- **Depends On**: `PLAN-022`, `PLAN-027`, `PLAN-057`, `PLAN-058`, `PLAN-066`, `PLAN-069`, `PLAN-072`, `PLAN-191`, `PLAN-192`, `PLAN-193`

## Scope

`write.ts`, `edit.ts`, `index.ts`.

## Acceptance & Verification

- `check-source 194` -> pending
- `compare 194` -> pending (Windows Vitest `tools.spec.ts` + `integration.spec.ts`)
- `tests.test_dsh_194_tool_fs` -> pending (5/5 unique mutations killed by `"TS vs Auto divergence"`)
- Zero `.rs`, LF-only, zero forbidden tokens, zero `.pyc`.
- Independent read-only review against `9c2670d3bce5275e0d1610272958121af87787bb` -> pending.
