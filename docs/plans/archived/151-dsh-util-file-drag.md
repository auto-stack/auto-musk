# PLAN-151 · `@deepseek-ai/dsh-util-file-drag` 文件导出命名与拖拽契约（**1/1 完整包**）

- **状态**：已完成并归档（2026-12-28；[交付报告](../../reports/151-dsh-util-file-drag.md) · [复审](../../reviews/151-dsh-util-file-drag.md)）
- **基线提交**：`3dbc8a0`（`main`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `027`, `034`

## 目标

完整移植 `@deepseek-ai/dsh-util-file-drag`（全部 1/1 源码文件：`src/index.ts`），纯 Auto 实现，零 `.rs`、零原生绑定。

## 范围

- `packages/util/file-drag/pac.at`
- `packages/util/file-drag/src/index.at`
- `upstream/maps/packages/util/file-drag/src/index.toml`
- `upstream/dsh.lock` `[leaves."151"]`、`tools/dsh/verify.py` `PLAN_SPECS["151"]`
- `tools/dsh/probes/dsh-util-file-drag{,-types}.ts`
- `packages/util/file-drag/tests/dsh_util_file_drag.spec.at`
- `tests/test_dsh_151_util_file_drag.py`（5 项语义变异，`max_workers=1`）
