# PLAN-159 · `@deepseek-ai/dsh-command-feedback` 会话级反馈事件、Remote 服务与 `/feedback` 命令（**2/2 完整包**）

- **状态**：已完成并归档（2026-12-28）
- **实现提交**：`8eb35b3`（`plan-159-dev`）
- **交付报告**：[docs/reports/159-dsh-command-feedback.md](../reports/159-dsh-command-feedback.md)
- **独立复审**：[docs/reviews/159-dsh-command-feedback.md](../reviews/159-dsh-command-feedback.md)（`VERDICT: PASS`，0 阻塞 / 3 非阻塞）
- **基线提交**：`581a575`（`main`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `027`, `044`, `052`, `074`, `105`

## 目标

完整移植 `@deepseek-ai/dsh-command-feedback`（全部 2/2 源码文件：`src/types.ts`、`src/index.ts`），纯 Auto 实现，零 `.rs`、零原生绑定，为 `PLAN-160`（`message-feedback`）提供共享 `FEEDBACK_CATEGORIES` 分类枚举。

## 范围

- `packages/feedback/command-feedback/pac.at`
- `packages/feedback/command-feedback/src/{types,index}.at`
- `upstream/maps/packages/feedback/command-feedback/src/{types,index}.toml`
- `upstream/dsh.lock` `[leaves."159"]`、`tools/dsh/verify.py` `PLAN_SPECS["159"]`
- `tools/dsh/probes/dsh-command-feedback{,-types}.ts`
- `packages/feedback/command-feedback/tests/dsh_command_feedback.spec.at`
- `tests/test_dsh_159_command_feedback.py`（5 项语义变异，`max_workers=1`）
