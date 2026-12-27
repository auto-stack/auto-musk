# PLAN-149 · `@deepseek-ai/dsh-session-stats` 会话统计投影单元（**4/4 完整包**）

- **状态**：实施中（2026-12-27）
- **基线提交**：`3117875`（`main`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `027`, `047`, `048`, `052`, `053`

## 目标

完整移植 `@deepseek-ai/dsh-session-stats`（全部 4/4 源码文件：`src/types.ts`、`src/client.ts`、`src/projection.ts`、`src/index.ts`），纯 Auto 实现，零 `.rs`、零原生绑定。

## 范围

- `packages/session/session-stats/pac.at`
- `packages/session/session-stats/src/{types,client,projection,index}.at`
- `upstream/maps/packages/session/session-stats/src/{types,client,projection,index}.toml`
- `upstream/dsh.lock` `[leaves."149"]`、`tools/dsh/verify.py` `PLAN_SPECS["149"]`
- `tools/dsh/probes/dsh-session-stats{,-types}.ts`
- `packages/session/session-stats/tests/dsh_session_stats.spec.at`
- `tests/test_dsh_149_session_stats.py`（5 项语义变异，`max_workers=1`）
