# PLAN-157 · `@deepseek-ai/dsh-session-title-llm` 会话标题 LLM 共享执行策略（**1/1 完整包**）

- **状态**：已完成并归档（2026-12-28；复审 `PASS`、`blocking_findings: 0`；交付报告见 [157-dsh-session-title-llm.md](../../reports/157-dsh-session-title-llm.md)）
- **基线提交**：`c6429ce`（`main`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `036`, `043`, `048`, `052`, `077`

## 目标

完整移植 `@deepseek-ai/dsh-session-title-llm`（全部 1/1 源码文件：`src/index.ts`），纯 Auto 实现，零 `.rs`、零原生绑定，为 `PLAN-158` 及所有模型驱动会话标题提供方提供共享配置校验、路由解析、输入字节限制、超时截止、`session/title-llm-request` 日志记录与流装配能力。

## 范围

- `packages/session/session-title-llm/pac.at`
- `packages/session/session-title-llm/src/index.at`
- `upstream/maps/packages/session/session-title-llm/src/index.toml`
- `upstream/dsh.lock` `[leaves."157"]`、`tools/dsh/verify.py` `PLAN_SPECS["157"]`
- `tools/dsh/probes/dsh-session-title-llm{,-types}.ts`
- `packages/session/session-title-llm/tests/dsh_session_title_llm.spec.at`
- `tests/test_dsh_157_session_title_llm.py`（5 项语义变异，`max_workers=1`）
