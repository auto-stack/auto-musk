# PLAN-197 — `@deepseek-ai/dsh-sandbox-windows-acl` Slice 2/2 (11/11 Complete Closure)

- **Status**: Completed (`VERDICT: PASS`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-sandbox-windows-acl`
- **Depends On**: `PLAN-027`, `PLAN-081`, `PLAN-082`, `PLAN-104`, `PLAN-111`, `PLAN-112`, `PLAN-196`

## Scope
Ported the remaining 5 source files of `@deepseek-ai/dsh-sandbox-windows-acl` to reach 11/11 closure:
- `src/grant.ts` → `packages/sandbox/sandbox-windows-acl/src/grant.at`
- `src/spawn.ts` → `packages/sandbox/sandbox-windows-acl/src/acl_spawn.at` (renamed because `spawn` is a reserved Auto keyword)
- `src/acl-skill.ts` → `packages/sandbox/sandbox-windows-acl/src/acl_skill.at`
- `src/runner.ts` → `packages/sandbox/sandbox-windows-acl/src/runner.at`
- `src/index.ts` → `packages/sandbox/sandbox-windows-acl/src/index.at`

## Verification Evidence
- `check-source 197`: PASS (`manifests=397 vendor=9 symbols=11`)
- `compare 197`: PASS (`vitest=35/35 auto_cases=3 traces=6`)
- `tests.test_dsh_197_sandbox_windows_acl`: `test_01`/`test_02`/`test_04` OK (`dcd9bf1`), `test_03_mutations_killed` 5/5 OK (`5a5e23b`, `1400.995s`)
- Independent read-only review (`f1f781b4-f865-4c0e-bc3e-3d475ab5f87e`): Round-2 `VERDICT: PASS` (`e459d00`, 0 blockers)
