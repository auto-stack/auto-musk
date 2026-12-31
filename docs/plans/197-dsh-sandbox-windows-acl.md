# PLAN-197 — `@deepseek-ai/dsh-sandbox-windows-acl` Slice 2/2 (11/11 Complete Closure)

- **Status**: In Progress (`plan-197-dev`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-sandbox-windows-acl`
- **Depends On**: `PLAN-027`, `PLAN-081`, `PLAN-082`, `PLAN-104`, `PLAN-111`, `PLAN-112`, `PLAN-196`

## Scope
Port the remaining 5 source files of `@deepseek-ai/dsh-sandbox-windows-acl` to reach 11/11 closure:
- `src/grant.ts` → `packages/sandbox/sandbox-windows-acl/src/grant.at`
- `src/spawn.ts` → `packages/sandbox/sandbox-windows-acl/src/acl_spawn.at`
- `src/acl-skill.ts` → `packages/sandbox/sandbox-windows-acl/src/acl_skill.at`
- `src/runner.ts` → `packages/sandbox/sandbox-windows-acl/src/runner.at`
- `src/index.ts` → `packages/sandbox/sandbox-windows-acl/src/index.at`

## Verification Contract
- `tools/dsh/verify.py check-source 197`
- `tools/dsh/verify.py compare 197` (upstream Vitest: `grant-failure-paths.spec.ts`, `index-failure-paths.spec.ts`, `acl-skill.spec.ts`)
- `python -B -m unittest tests.test_dsh_197_sandbox_windows_acl -v` (4/4 OK, 5/5 mutations killed)
- Independent read-only review (`VERDICT: PASS`, 0 blockers)
