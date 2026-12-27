# PLAN-152 · `@deepseek-ai/dsh-util-ripgrep` 打包 ripgrep 解析与流式行读取（**1/1 完整包**）

- **状态**：已完成并归档（2026-12-28；[交付报告](../../reports/152-dsh-util-ripgrep.md) · [复审](../../reviews/152-dsh-util-ripgrep.md)）
- **基线提交**：`0e14e0c`（`main`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `027`, `082`

## 目标

完整移植 `@deepseek-ai/dsh-util-ripgrep`（全部 1/1 源码文件：`src/index.ts`），纯 Auto 实现，零 `.rs`、零原生绑定，解锁 `fs/tool-fs-search` 与 `api/workspace-files`。

## 范围

- `packages/util/ripgrep/pac.at`
- `packages/util/ripgrep/src/index.at`
- `upstream/maps/packages/util/ripgrep/src/index.toml`
- `upstream/dsh.lock` `[leaves."152"]`、`tools/dsh/verify.py` `PLAN_SPECS["152"]`
- `tools/dsh/probes/dsh-util-ripgrep{,-types}.ts`
- `packages/util/ripgrep/tests/dsh_util_ripgrep.spec.at`
- `tests/test_dsh_152_util_ripgrep.py`（5 项语义变异，`max_workers=1`）
