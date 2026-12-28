# PLAN-161 交付报告 · `@deepseek-ai/dsh-session-telemetry`

- **状态**：已完成并归档（2026-12-28）
- **实现提交**：`1e72b70`（`plan-161-dev`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **交付范围**：`packages/session/session-telemetry/`（2/2 源文件：`src/coordinator.ts`、`src/index.ts`）

## 验证结果

| 检查项 | 结果 |
|---|---|
| `check-source 161` | PASS（`manifests=397 vendor=9 symbols=9`） |
| `compare 161` | PASS（`vitest=41/41 auto_cases=3 traces=6 bin_sha256=9273fe28937cdb6f`） |
| `python -B -m unittest tests.test_dsh_161_session_telemetry -v` | `4/4 OK`（`1839.100s`，5/5 变异被 `"TS vs Auto divergence"` 击杀） |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 4`，见[复审](../reviews/161-dsh-session-telemetry.md)） |

## 关键实现与修正

1. `handoffCursor` 与 `adopted` 基于 `same_ref` 模拟 `WeakMap<Session, SessionSeqCursor>` 与 `Set<Session>` 对象身份，确保新 `Session` 实例不会复用旧游标。
2. `contain` 使用真实 `try/catch` + `take_thrown_val` + `ctx.logger.warn`；`redact` 调用 `ctx.waterfall("session-telemetry/record", ...)`（fail-closed）；`deliver` 仅在 `backend.emit` 正常返回后推进游标。
3. 时间戳采用 `JsDate.now().ms` 与 `JsVal.of_float(...)`，数值 tag 同时兼容 `JS_INT (3)` 与 `JS_FLOAT (13)`，并移除误用的 `TAG_FROZEN_OBJECT = 10`（`JS_NAN`）。
4. 规范脚本通过 `proxy_set(ctx, "logger", lg, ctx)` 注入 `warn` 监听以匹配 Cordis `ctx.logger` 的包装语义；`PLAN_SPECS["161"].auto_pac_deps` 补齐传递依赖 `dsh_typert_protocol`。
