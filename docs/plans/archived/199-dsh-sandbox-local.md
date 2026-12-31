# PLAN-199 — `@deepseek-ai/dsh-sandbox-local` (2/2 Complete Closure, `packages/sandbox/*` 100%)

- **Status**: Completed (`VERDICT: PASS`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-sandbox-local`
- **Depends On**: `PLAN-022`, `PLAN-027`, `PLAN-036`, `PLAN-065`, `PLAN-197`, `PLAN-198`

## Scope
Ported both source files of `@deepseek-ai/dsh-sandbox-local`:
- `src/profiles.ts` → `packages/sandbox/sandbox-local/src/profiles.at`
- `src/index.ts` → `packages/sandbox/sandbox-local/src/index.at`

## Verification Evidence
- `check-source 199`: PASS (`manifests=397 vendor=9 symbols=7`)
- `compare 199`: PASS (`vitest=skip(probe) auto_cases=3 traces=6`)
- `tests.test_dsh_199_sandbox_local`: `4/4 OK` (`1295.005s`, 5/5 mutations killed on `9dfd6f5`)
- Independent read-only review (`181e3551-0ee0-4b96-ba84-d249eee71138`): Round-2 `VERDICT: PASS` (`9dfd6f5`, 0 blockers)
