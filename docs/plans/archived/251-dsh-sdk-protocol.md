# PLAN-251 — `@deepseek-ai/dsh-sdk-protocol` (3/3 Complete Closure)

- **Status**: Done (Archived, `VERDICT: PASS`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-sdk-protocol`
- **Depends On**: none

## Scope
Port all 3 source files of `@deepseek-ai/dsh-sdk-protocol`:
- `src/types.ts` → `packages/sdk/protocol/src/types.at`
- `src/transport.ts` → `packages/sdk/protocol/src/transport.at`
- `src/index.ts` → `packages/sdk/protocol/src/index.at`

## Verification Results
- `tools/dsh/verify.py check-source 251`: PASS (`manifests=397 vendor=9 symbols=15`)
- `tools/dsh/verify.py compare 251`: PASS (`vitest=19/19 auto_cases=3 traces=6 bin_sha256=fe8ad12b15cfe240`)
- `python -B -m unittest tests.test_dsh_251_sdk_protocol -v`: `4/4 OK` (`817.306s`, 5/5 mutations killed)
- Independent read-only review: `VERDICT: PASS` (`b717f1f`, 0 blockers)
