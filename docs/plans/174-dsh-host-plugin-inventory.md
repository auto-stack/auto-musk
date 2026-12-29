# PLAN-174: `@deepseek-ai/dsh-host-plugin-inventory` (Complete Package 2/2)

- **Status**: In progress
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-host-plugin-inventory` (`packages/host/plugin-inventory`, **2/2 complete package**, 198L)
- **Worktree**: `D:/autostack/.wt/musk-174/auto-musk` (`plan-174-dev`)

## Scope
Port both source files 1:1 to pure Auto:
1. `packages/host/plugin-inventory/src/types.ts` (`c79de21ec1be4699e00b4647819e9f4686d94012`, 77L) -> `src/types.at`
2. `packages/host/plugin-inventory/src/index.ts` (`a47c673ba9e4ab15039c67fabf2cfe5dd9a09ea7`, 121L) -> `src/index.at`

## Verification Plan
- `python -B tools/dsh/verify.py check-source 174 --repo D:/github/deepseek-harness`
- `python -B tools/dsh/verify.py compare 174 --repo D:/github/deepseek-harness` (upstream `inventory.spec.ts`, 3 Auto/TS parity cases, 6 traces)
- `python -B -m unittest tests.test_dsh_174_host_plugin_inventory -v` (5/5 mutations killed by `"TS vs Auto divergence"`)
- Independent read-only review (`VERDICT: PASS`, 0 blocking)
- Rebase onto `main` + `range-diff` + `wt-guard.ps1` + `--ff-only` merge + post-merge verify (`3/3 OK`)
