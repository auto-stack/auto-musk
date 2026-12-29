# PLAN-176: `@deepseek-ai/dsh-goal` Service & Projection Entry (Slice 2/2)

- **Status**: In progress
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-goal` (`packages/goal/goal`, Slice 2/2: `index.ts`, 652L — **closes 6/6 complete package**)
- **Worktree**: `D:/autostack/.wt/musk-176/auto-musk` (`plan-176-dev`)

## Scope
Port `packages/goal/goal/src/index.ts` (`3d54ed75d6d15ff61468d0a2d6aa4109bd543311`) 1:1 to pure Auto, leaving PLAN-175's 5 verified core files intact:
- `goalProjectionSchema` & `goalProjectionStateSchema` (strict keys + `superRefine` checks: `seenGoalIds` coverage, `updatedAt >= createdAt`, `roundsStarted <= maxGoalRounds`)
- `applyGoalProjection` & `goalProjectionDefinition` (`key: 'goal'`, `stateVersion: 6`, `wire: { viewSchema, view }`)
- `Config` / `ResolvedConfig` / `resolveMaxGoalRounds` / `resolveObjective` / `resolveCreateGoal` / `resolveBlockReason`
- `GoalService` extending `TypertRemoteService` (`inject: ['agents', 'sessionProjections']`, `Config` schema default `256`, per-session runtime activation state, `[Service.init]` wrapped in `try/catch -> promise_reject`, `get`, `disarm`, `create`, `edit`, `pause`, `resume`, `complete`, `block`, `clear`, `remoteExportCreate`, `@Remote` descriptors including `exportName: 'create'`, `goal/activation-changed` and `agentEvents(...).emit('goal/changed', ...)`)
- Full barrel re-exports from `types`, `domain`, `runtime`, `fold`

## Verification Plan
- `python -B tools/dsh/verify.py check-source 176 --repo D:/github/deepseek-harness`
- `python -B tools/dsh/verify.py compare 176 --repo D:/github/deepseek-harness` (upstream `goal.spec.ts`, 3 Auto/TS parity cases, 6 traces)
- `python -B -m unittest tests.test_dsh_176_goal -v` (5/5 mutations killed by `"TS vs Auto divergence"`)
- Independent read-only review (`VERDICT: PASS`, 0 blocking)
- Rebase onto `main` + `range-diff` + `wt-guard.ps1` + `--ff-only` merge + post-merge verify (`3/3 OK`)
