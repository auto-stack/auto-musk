# PLAN-251 — `@deepseek-ai/dsh-sdk-protocol` (3/3 Complete Closure)

- **Status**: In Progress (`plan-251-dev`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-sdk-protocol`
- **Depends On**: none

## Scope
Port all 3 source files of `@deepseek-ai/dsh-sdk-protocol`:
- `src/types.ts` → `packages/sdk/protocol/src/types.at`
- `src/transport.ts` → `packages/sdk/protocol/src/transport.at`
- `src/index.ts` → `packages/sdk/protocol/src/index.at`

## Verification Contract
- `tools/dsh/verify.py check-source 251`
- `tools/dsh/verify.py compare 251` (upstream Vitest: `transport.spec.ts`)
- `python -B -m unittest tests.test_dsh_251_sdk_protocol -v` (4/4 OK, 5/5 mutations killed)
- Independent read-only review (`VERDICT: PASS`, 0 blockers)
