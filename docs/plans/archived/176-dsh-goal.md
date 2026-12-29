# PLAN-176: `@deepseek-ai/dsh-goal` Service & Projection Entry (Slice 2/2)

- **Status**: Completed
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-goal` (`packages/goal/goal`, Slice 2/2: `index.ts`, 652L — **closes 6/6 complete package**)
- **Review**: [176-dsh-goal.md](../../reviews/176-dsh-goal.md) (`VERDICT: PASS`, 0 blocking)
- **Report**: [176-dsh-goal.md](../../reports/176-dsh-goal.md)

## Scope
Port `packages/goal/goal/src/index.ts` (`3d54ed75d6d15ff61468d0a2d6aa4109bd543311`) 1:1 to pure Auto, leaving PLAN-175's 5 verified core files intact:
- `goalProjectionSchema` & `goalProjectionStateSchema` (strict keys + `superRefine` checks: `seenGoalIds` coverage, `updatedAt >= createdAt`, `roundsStarted <= maxGoalRounds`)
- `applyGoalProjection` & `goalProjectionDefinition` (`key: 'goal'`, `stateVersion: 6`, `wire: { viewSchema, view }`)
- `Config` / `ResolvedConfig` / `resolveMaxGoalRounds` / `resolveObjective` / `resolveCreateGoal` / `resolveBlockReason`
- `GoalService` extending `TypertRemoteService` (`inject: ['agents', 'sessionProjections']`, `Config` schema default `256`, per-session runtime activation state, `[Service.init]` wrapped in `try/catch -> promise_reject`, `get`, `disarm`, `create`, `edit`, `pause`, `resume`, `complete`, `block`, `clear`, `remoteExportCreate`, `@Remote` descriptors including `exportName: 'create'`, `goal/activation-changed` and `agentEvents(...).emit('goal/changed', ...)`)
- Full barrel re-exports from `types`, `domain`, `runtime`, `fold`

## Verification Results
- `0d0b65b`: `check-source 176` `PASS` (`manifests=397 vendor=9 symbols=11`), `compare 176` `PASS` (`vitest=36/36`, `auto_cases=3`, `traces=6`, `bin_sha256=141826a854cd78eb`), `tests.test_dsh_176_goal` `4/4 OK` (`984.911s`, 5/5 mutations killed by `"TS vs Auto divergence"`)
- `b9a4b30` (review fix): `test_01_check_source_and_purity` + `test_04_compare_parity` `2/2 OK` (`191.059s`), independent round-2 review `VERDICT: PASS` (0 blocking)
