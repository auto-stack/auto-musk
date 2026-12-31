# PLAN-198 — `@deepseek-ai/node-addon-system` (2/2 TS Entry Closure)

- **Status**: Completed (`VERDICT: PASS`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/node-addon-system` (BSD-3-Clause, `upstream/licenses/node-addon-system-LICENSE`)
- **Depends On**: none (unblocks `PLAN-199` `@deepseek-ai/dsh-sandbox-local`)

## Scope
Ported both TypeScript entry files from `native/system/packages/entry/src/`:
- `src/index.ts` (`landlock-run`) → `packages/native/node-addon-system/src/index.at`
- `src/flock.ts` (`flock`) → `packages/native/node-addon-system/src/flock.at`

## Verification Evidence
- `check-source 198`: PASS (`manifests=397 vendor=9 symbols=8`)
- `compare 198`: PASS (`vitest=skip(probe) auto_cases=3 traces=6`)
- `tests.test_dsh_198_node_addon_system`: `4/4 OK` (`1034.705s`, 5/5 mutations killed on `ea82d2f`)
- Independent read-only review (`df8c16a4-c1a5-4183-a7f2-20b59b9e932e`): Round-2 `VERDICT: PASS` (`ea82d2f`, 0 blockers)
