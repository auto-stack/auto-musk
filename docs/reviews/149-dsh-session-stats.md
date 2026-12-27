# PLAN-149 独立复审 · `@deepseek-ai/dsh-session-stats`（4/4）

- **复审日期**：2026-12-27
- **被审提交**：`plan-149-dev` @ `1b61782`（基线 `3117875`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **结论**：`VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 4`）

## 审计摘要

1. **Diff 与共享文件**：共 16 文件（`+1384`，零删除），`tools/dsh/verify.py`（`+61`）与 `upstream/dsh.lock`（`+42`）纯新增。
2. **源码等价（4/4）**：`types.at`/`client.at` 镜像类型导出；`projection.at` 完整对齐 strict `stateSchema`/`viewSchema` 校验、`init`、`apply` 引用保持、`step/start`、`assistant/attempt` 首 token 锁定、`assistant/message`（`llmMs`/`ttftMs`/`ttftSteps`/`decodeMs`/`decodeTokens`、`ss_usage_output_tokens`）、`tool/call` + own-key `has_own` `tool/result` 原型名防护、`step/end` 回合去重、`turn/end` `pendingCalls` 清理、`f64` 时钟算术与 `ss_num`、`summary: false`；`index.at` 完整对齐 `name`、`inject_services`、`apply`。
3. **锁文件与映射**：6 个上游 blob SHA、`depends_on = ["010","027","047","048","052","053"]`、`scc_shared_targets = []`、`scc_deferred_sources = []` 及 4 份 `.toml` 映射完全一致。
4. **纯度**：零 `.rs`、零 CRLF、零禁用 token，跨包导入全部走 `*.index.*` barrel。
5. **探针与变异**：5 cases / 10 traces 1:1 对齐；5/5 变异锚点唯一且全绿击杀。

## 非阻塞意见（4）

1. `packages/session/session-stats/src/projection.at:116-146`：`ss_validate_state` 未额外排除非纯对象/数组作为 `pendingCalls`。
2. `packages/session/session-stats/src/projection.at:219-225`：`ss_f64` 对非数值输入回退 `0.0d`。
3. 双端探针未单列 `tool-call-delta` 首 token 检测与 checkpoint 续算，且变异集未单列 `has_own` 变异（实现均对齐且已由上游 `18/18` Vitest 与 `case_3` 覆盖）。
4. `docs/plans/149-dsh-session-stats.md:3`：待归档更新状态（本次合并已归档）。
