# PLAN-153 · `@deepseek-ai/dsh-plugin-market-index` 插件市场索引格式校验与安装参数（**2/2 完整包**）

- **状态**：已完成并归档（2026-12-28；[交付报告](../../reports/153-dsh-plugin-market-index.md) · [复审](../../reviews/153-dsh-plugin-market-index.md)）
- **基线提交**：`1c2da07`（`main`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `027`, `034`

## 目标

完整移植 `@deepseek-ai/dsh-plugin-market-index`（全部 2/2 源码文件：`src/types.ts`、`src/index.ts`），纯 Auto 实现，零 `.rs`、零原生绑定，解锁 `boot/plugin-market`。

## 范围

- `packages/util/plugin-market-index/pac.at`
- `packages/util/plugin-market-index/src/{types,index}.at`
- `upstream/maps/packages/util/plugin-market-index/src/{types,index}.toml`
- `upstream/dsh.lock` `[leaves."153"]`、`tools/dsh/verify.py` `PLAN_SPECS["153"]`
- `tools/dsh/probes/dsh-plugin-market-index{,-types}.ts`
- `packages/util/plugin-market-index/tests/dsh_plugin_market_index.spec.at`
- `tests/test_dsh_153_plugin_market_index.py`（5 项语义变异，`max_workers=1`）
