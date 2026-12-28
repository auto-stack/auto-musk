# PLAN-158 · `@deepseek-ai/dsh-session-title-first-prompt-llm` 首条用户消息 LLM 标题提供方（**1/1 完整包，闭合 `session-title*` 3/3**）

- **状态**：已完成并归档（2026-12-28；复审 `PASS`、`blocking_findings: 0`；交付报告见 [158-dsh-session-title-first-prompt-llm.md](../../reports/158-dsh-session-title-first-prompt-llm.md)）
- **基线提交**：`c08bacd`（`main`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `036`, `048`, `077`, `157`

## 目标

完整移植 `@deepseek-ai/dsh-session-title-first-prompt-llm`（全部 1/1 源码文件：`src/index.ts`），纯 Auto 实现，零 `.rs`、零原生绑定，闭合 `session-title*` 家族 **3/3**（`session-title`、`session-title-llm`、`session-title-first-prompt-llm`）。

## 范围

- `packages/session/session-title-first-prompt-llm/pac.at`
- `packages/session/session-title-first-prompt-llm/src/index.at`
- `upstream/maps/packages/session/session-title-first-prompt-llm/src/index.toml`
- `upstream/dsh.lock` `[leaves."158"]`、`tools/dsh/verify.py` `PLAN_SPECS["158"]`
- `tools/dsh/probes/dsh-session-title-first-prompt-llm{,-types}.ts`
- `packages/session/session-title-first-prompt-llm/tests/dsh_session_title_first_prompt_llm.spec.at`
- `tests/test_dsh_158_session_title_first_prompt_llm.py`（5 项语义变异，`max_workers=1`）
