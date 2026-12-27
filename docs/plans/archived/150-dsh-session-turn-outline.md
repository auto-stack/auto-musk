# PLAN-150 · `@deepseek-ai/dsh-session-turn-outline` 会话回合大纲投影单元（**4/4 完整包**）

- **状态**：已完成并归档（2026-12-27；[交付报告](../../reports/150-dsh-session-turn-outline.md) · [复审](../../reviews/150-dsh-session-turn-outline.md)）
- **基线提交**：`26eddec`（`main`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `027`, `052`, `053`

## 目标

完整移植 `@deepseek-ai/dsh-session-turn-outline`（全部 4/4 源码文件：`src/types.ts`、`src/client.ts`、`src/projection.ts`、`src/index.ts`），纯 Auto 实现，零 `.rs`、零原生绑定。

## 范围

- `packages/session/session-turn-outline/pac.at`
- `packages/session/session-turn-outline/src/{types,client,projection,index}.at`
- `upstream/maps/packages/session/session-turn-outline/src/{types,client,projection,index}.toml`
- `upstream/dsh.lock` `[leaves."150"]`、`tools/dsh/verify.py` `PLAN_SPECS["150"]`
- `tools/dsh/probes/dsh-session-turn-outline{,-types}.ts`
- `packages/session/session-turn-outline/tests/dsh_session_turn_outline.spec.at`
- `tests/test_dsh_150_session_turn_outline.py`（5 项语义变异，`max_workers=1`）
