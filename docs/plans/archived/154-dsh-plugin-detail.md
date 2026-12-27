# PLAN-154 · `@deepseek-ai/dsh-plugin-detail` 插件详情文档与图片文件源（**5/5 完整包**）

- **状态**：已完成并归档（2026-12-28；[交付报告](../../reports/154-dsh-plugin-detail.md) · [复审](../../reviews/154-dsh-plugin-detail.md)）
- **基线提交**：`294af1a`（`main`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `027`

## 目标

完整移植 `@deepseek-ai/dsh-plugin-detail`（全部 5/5 源码文件：`src/types.ts`、`src/response.ts`、`src/files.ts`、`src/document.ts`、`src/index.ts`），纯 Auto 实现，零 `.rs`、零原生绑定，解锁 `boot/plugin-manager` 与 `boot/plugin-market`。

## 范围

- `packages/util/plugin-detail/pac.at`
- `packages/util/plugin-detail/src/{types,response,files,document,index}.at`
- `upstream/maps/packages/util/plugin-detail/src/{types,response,files,document,index}.toml`
- `upstream/dsh.lock` `[leaves."154"]`、`tools/dsh/verify.py` `PLAN_SPECS["154"]`
- `tools/dsh/probes/dsh-plugin-detail{,-types}.ts`
- `packages/util/plugin-detail/tests/dsh_plugin_detail.spec.at`
- `tests/test_dsh_154_plugin_detail.py`（5 项语义变异，`max_workers=1`）
