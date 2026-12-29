# PLAN-175: `@deepseek-ai/dsh-goal` Core (Slice 1/2)

- **Status**: In progress
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-goal` (`packages/goal/goal`, Slice 1/2: 5/6 files, 654L)
- **Worktree**: `D:/autostack/.wt/musk-175/auto-musk` (`plan-175-dev`)

## Scope
Port the 5 core files 1:1 to pure Auto (deferring `index.ts` to `PLAN-176`):
1. `packages/goal/goal/src/types.ts` (`f7078de673bcd60137c9218a272056d6905f0e50`, 149L) -> `src/types.at`
2. `packages/goal/goal/src/domain.ts` (`63f1573dc7dab6e8cdffa73b0037a8daea6cd5b1`, 116L) -> `src/domain.at`
3. `packages/goal/goal/src/client.ts` (`ffe3de29b7c55b043fa4d0bddcafd301616c393b`, 10L) -> `src/client.at`
4. `packages/goal/goal/src/runtime.ts` (`2f5c40735aad3c6504ab7b6ace38a5ad8575535b`, 30L) -> `src/runtime.at`
5. `packages/goal/goal/src/fold.ts` (`6396c7f75b50348f97c9aefd1ce1cad3696b6f8f`, 349L) -> `src/fold.at`

## Verification Plan
- `python -B tools/dsh/verify.py check-source 175 --repo D:/github/deepseek-harness`
- `python -B tools/dsh/verify.py compare 175 --repo D:/github/deepseek-harness` (upstream `projection.spec.ts`, 3 Auto/TS parity cases, 6 traces)
- `python -B -m unittest tests.test_dsh_175_goal_core -v` (5/5 mutations killed by `"TS vs Auto divergence"`)
- Independent read-only review (`VERDICT: PASS`, 0 blocking)
- Rebase onto `main` + `range-diff` + `wt-guard.ps1` + `--ff-only` merge + post-merge verify (`3/3 OK`)
