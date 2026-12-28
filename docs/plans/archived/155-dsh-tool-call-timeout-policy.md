# PLAN-155 · `@deepseek-ai/dsh-tool-call-timeout-policy` 协作式工具调用超时守卫（**1/1 完整包**）

- **状态**：已完成并归档（2026-12-28；[交付报告](../../reports/155-dsh-tool-call-timeout-policy.md) · [复审](../../reviews/155-dsh-tool-call-timeout-policy.md)）
- **基线提交**：`b6c252c`（`main`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `027`, `043`, `058`

## 目标

完整移植 `@deepseek-ai/dsh-tool-call-timeout-policy`（全部 1/1 源码文件：`src/index.ts`），纯 Auto 实现，零 `.rs`、零原生绑定。

## 范围

- `packages/guard/timeout-policy/pac.at`
- `packages/guard/timeout-policy/src/index.at`
- `upstream/maps/packages/guard/timeout-policy/src/index.toml`
- `upstream/dsh.lock` `[leaves."155"]`、`tools/dsh/verify.py` `PLAN_SPECS["155"]`
- `tools/dsh/probes/dsh-tool-call-timeout-policy{,-types}.ts`
- `packages/guard/timeout-policy/tests/dsh_tool_call_timeout_policy.spec.at`
- `tests/test_dsh_155_tool_call_timeout_policy.py`（5 项语义变异，`max_workers=1`）
