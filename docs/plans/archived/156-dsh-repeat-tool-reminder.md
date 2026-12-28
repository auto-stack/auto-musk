# PLAN-156 · `@deepseek-ai/dsh-repeat-tool-reminder` 重复工具调用检测与提醒守卫（**1/1 完整包，闭合 `packages/guard/` 2/2**）

- **状态**：已完成并归档（2026-12-28；复审 `PASS`、`blocking_findings: 0`；交付报告见 [156-dsh-repeat-tool-reminder.md](../../reports/156-dsh-repeat-tool-reminder.md)）
- **基线提交**：`6b79e0f`（`main`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `048`, `052`, `056`, `058`

## 目标

完整移植 `@deepseek-ai/dsh-repeat-tool-reminder`（全部 1/1 源码文件：`src/index.ts`），纯 Auto 实现，零 `.rs`、零原生绑定，闭合 `packages/guard/` 2/2。

## 范围

- `packages/guard/repeat-tool-reminder/pac.at`
- `packages/guard/repeat-tool-reminder/src/index.at`
- `upstream/maps/packages/guard/repeat-tool-reminder/src/index.toml`
- `upstream/dsh.lock` `[leaves."156"]`、`tools/dsh/verify.py` `PLAN_SPECS["156"]`
- `tools/dsh/probes/dsh-repeat-tool-reminder{,-types}.ts`
- `packages/guard/repeat-tool-reminder/tests/dsh_repeat_tool_reminder.spec.at`
- `tests/test_dsh_156_repeat_tool_reminder.py`（5 项语义变异，`max_workers=1`）
