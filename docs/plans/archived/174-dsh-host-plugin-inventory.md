# PLAN-174: `@deepseek-ai/dsh-host-plugin-inventory` (Complete Package 2/2)

- **Status**: Completed
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-host-plugin-inventory` (`packages/host/plugin-inventory`, **2/2 complete package**, 198L)
- **Review**: [174-dsh-host-plugin-inventory.md](../../reviews/174-dsh-host-plugin-inventory.md) (`PASS`, 0 blocking)
- **Report**: [174-dsh-host-plugin-inventory.md](../../reports/174-dsh-host-plugin-inventory.md)

## Scope
Port both source files 1:1 to pure Auto:
1. `packages/host/plugin-inventory/src/types.ts` (`c79de21ec1be4699e00b4647819e9f4686d94012`, 77L) -> `src/types.at`
2. `packages/host/plugin-inventory/src/index.ts` (`a47c673ba9e4ab15039c67fabf2cfe5dd9a09ea7`, 121L) -> `src/index.at`

## Verification Results
- `python -B tools/dsh/verify.py check-source 174 --repo D:/github/deepseek-harness` -> `PASS` (`manifests=397 vendor=9 symbols=10`)
- `python -B tools/dsh/verify.py compare 174 --repo D:/github/deepseek-harness` (post-fix `c30cee7`) -> `PASS` (`vitest=9/9`, `auto_cases=3`, `traces=6`, `bin_sha256=0e9f21c2bf9025d9`)
- `python -B -m unittest tests.test_dsh_174_host_plugin_inventory -v` (pre-fix `2fa65a5`) -> `4/4 OK` (`1016.428s`, 5/5 mutations killed by `"TS vs Auto divergence"`)
- Independent read-only review (`b4447a98-8a54-47a3-8021-0a363ddbb1c3`) -> Round 1 `BLOCK` (1 blocking sync throw) -> Round 2 `VERDICT: PASS` (`c30cee7`, 0 blocking)
