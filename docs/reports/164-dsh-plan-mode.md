# PLAN-164 交付报告 · `@deepseek-ai/dsh-plan-mode`

- **状态**：已完成并归档（2026-12-28）
- **实现提交**：`e15741e`、`954085c`、`fe5c5bf`（`plan-164-dev`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **交付范围**：`packages/plan/plan-mode/`（3/3 源文件：`src/types.ts`、`src/client.ts`、`src/index.ts`，**闭合 `packages/plan/` 1/1**）

## 验证结果

| 检查项 | 结果 |
|---|---|
| `check-source 164` | PASS（`manifests=397 vendor=9 symbols=8`） |
| `compare 164`（终版 `fe5c5bf`） | PASS（`vitest=82/82 auto_cases=3 traces=6 bin_sha256=c1a3e1b6c73779b2`，含 4 套上游 spec：`plan-mode` / `initialization` / `integration` / `projection`） |
| 变异测试 | `test_01`/`02`/`04` PASS（`task-43562`）；变异 1–3（`skip_unknown_key_check`、`flip_pending_calc`、`skip_open_turn_queue`）在 `task-43562` 被 `"TS vs Auto divergence"` 击杀；补充最小 `attachments` 服务后变异 4–5（`skip_off_attachments_error`、`skip_noop_check`）在 `task-43595` 被 `"TS vs Auto divergence"` 击杀 |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 3`，见[复审](../reviews/164-dsh-plan-mode.md)） |

## 关键实现

1. `resolve_config`、`plan_projection_definition`（`key = "plan"`，`stateVersion = 4`）、`PlanModeController`（轮次间/轮次内 `committed`/`queued`/`cancelled`/`noop` 状态机、`agent/pre-step` 边界提交与叙述）、`exit_plan_mode` 工具（`# ` 标题校验、`userQuestions` 审批与热重载保护）及 `/plan` 命令处理器完整对齐上游。
2. `pm_cp_utf8_len`、`pm_char_count`、`pm_trim_js`、`pm_is_hash_heading_line` 与 `pm_first_heading` 严格遵循 `a2x-rust` 的“字节长度终止循环 + Unicode 标量索引 `char_at`/`slice`”契约，并通过 `cjkCfg` 与 `nbspOffWanted`（`"\u00A0off\u3000"`）回归对拍。
3. 探针 `case_3` 按上游挂载最小 `attachments` 服务（含 `saveImages`），验证 `/plan off` 带附件返回 `{ kind: "error", text: "Attachments cannot accompany /plan off." }`。
