# PLAN-274：`@deepseek-ai/dsh-plugin-package-inventory-deepseek`（整包闭合 2/2）

- **状态**: 已完成（归档）
- **上游包**: `@deepseek-ai/dsh-plugin-package-inventory-deepseek`（`packages/llm/plugin-package-inventory-deepseek`）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置依赖**: `010`（`cosmokit`）、`022`（`schemastery`）、`027`（`cordis`）、`034`（`brand`）

## 交付清单
- `packages/llm/plugin-package-inventory-deepseek/pac.at`
- `packages/llm/plugin-package-inventory-deepseek/src/types.at`
- `packages/llm/plugin-package-inventory-deepseek/src/index.at`
- `packages/llm/plugin-package-inventory-deepseek/tests/dsh_plugin_package_inventory_deepseek.spec.at`
- `tools/dsh/probes/dsh-plugin-package-inventory-deepseek.ts`
- `tools/dsh/probes/dsh-plugin-package-inventory-deepseek-types.ts`
- `upstream/maps/packages/llm/plugin-package-inventory-deepseek/src/{types,index}.toml`
- `tests/test_dsh_274_plugin_package_inventory_deepseek.py`

## 验收结果
- `check-source 274`: PASS（`manifests=397 vendor=9 symbols=6`）
- `compare 274`: PASS（`vitest=48/48 auto_cases=3 traces=3 bin_sha256=317923abbd7129f1`）
- `unittest tests.test_dsh_274_plugin_package_inventory_deepseek`: **`Ran 4 tests in 914.570s — OK`**（5/5 变异严格击杀）
- 独立复审: Round-2 `VERDICT: PASS`（0 阻塞项；首轮指出 `entry.disabled` 与 `bare_base` 锚点链两处问题，已在 `91bf06f` 修复并补充 `pkg-disabled`/`pkg-group` 覆盖）
