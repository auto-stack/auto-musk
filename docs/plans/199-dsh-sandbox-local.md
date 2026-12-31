# PLAN-199 — `@deepseek-ai/dsh-sandbox-local` (2/2 Complete Closure, `packages/sandbox/*` 100%)

- **Status**: In Progress (`plan-199-dev`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-sandbox-local`
- **Depends On**: `PLAN-022`, `PLAN-027`, `PLAN-036`, `PLAN-065`, `PLAN-197`, `PLAN-198`

## Scope
Port both source files of `@deepseek-ai/dsh-sandbox-local`:
- `src/profiles.ts` → `packages/sandbox/sandbox-local/src/profiles.at`
- `src/index.ts` → `packages/sandbox/sandbox-local/src/index.at`

## Verification Contract
- `tools/dsh/verify.py check-source 199`
- `tools/dsh/verify.py compare 199` (`upstream_spec_rel=""`, upstream `windowsUnsupportedPackages`, dual-side TS/Auto probe)
- `python -B -m unittest tests.test_dsh_199_sandbox_local -v` (4/4 OK, 5/5 mutations killed)
- Independent read-only review (`VERDICT: PASS`, 0 blockers)
