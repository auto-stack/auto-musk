# PLAN-226 独立只读复审报告：`@deepseek-ai/dsh-api-session-controller` Batch 7（39/40）

- **最终结论**: `VERDICT: PASS`
- **blocking_findings**: `0`
- **复审范围**: `D:/autostack/.wt/musk-226/auto-musk` 对比冻结上游 `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb`
- **复审子代理**: `b361cff1-8edb-4fd0-948e-4ae78cac2717`（严格只读）

## 首轮阻塞项与修复闭环

- **首轮结论**: `VERDICT: FAIL`, `blocking_findings: 1`
  - **阻塞项 #1**: `packages/api/session-controller/src/commands.at:1033, 1061, 1077` — `cm_admit_err_val` 在幂等重试命中时返回 `{ accepted: true }`，上述 3 处调用点无条件包裹了 `promise_reject(...)`，导致已入账重试误判为 reject。
  - **修复**: 提取 `cm_admit_settle(st, err)`（当 `r.has_own(JsKey.str("accepted"))` 时 resolve `r`，否则 `promise_reject(r)`），统一替换全部 4 处调用点（`prompt_img_checked`、`prompt_admitted` 2 处、`prompt_admit_err`）。重跑 `compare 226` 通过（`bin_sha256=2ed23e992467afb7`）。
- **复审结论**: `VERDICT: PASS`, `blocking_findings: 0`（确认全部 4 处调用点已切换，无残留直调 `cm_admit_err_val`）。

## 核查结果

- **范围与累计进度**: 上游 `src/*.ts` = **40**，Auto `src/*.at` = **39**，符号表 = **39**；唯一剩余 `scc_deferred_sources` = `packages/api/session-controller/src/index.ts`。未触碰 `PLAN-250+` 或无关计划。
- **锁文件、符号表与校验规范**: `[leaves."226"]` 全部 blob SHA 与上游 `rev-parse` 一致；`agent.toml` 与 `commands.toml` 完整映射全部 9 个导出符号且 `rust_ffi = false`；`tools/dsh/verify.py` diff 严格为新增 `PLAN_SPECS["226"]`（零改动其余 PlanSpec）。
- **纯 Auto 卫生性**: 零 `.rs`、零 CRLF、零 symlink/junction/reparse point、零禁用 token。
- **变异测试**: 全部 8 项变异锚点唯一（`count == 1`），语义有效且严格断言 `"TS vs Auto divergence"`。

## 非阻塞备注

1. `agent.at:521`: `ag_create_agent` 读取可选 `ctx.__mkdir` 钩子而非直调 `node:fs/promises` `mkdir`（与仓内惯例一致）。
2. `agent.at:633, 1142`: `ag_str(target.share()) == ag_str(current)` 会把 `undefined` 与 `""` 折叠为 `""`。
3. `agent.at:167`: `ag_is_already_owned` 未额外校验 `js_instanceof(err, js_base_error_proto())`。
4. `agent.at:373`: 内部 `ApiSessionStartedSinceObserved` 使用非空提示消息（未导出且按 `instanceof` 匹配）。
5. `commands.at:784`: `fork_got_obs` 中 `workspaceRegistry.list()` 位于 `try/catch` 之外。
6. `commands.at:867`: `fork_composed` 在 `agents.create(...)` 前调用 `cm_dispose_sync(source)`。
7. `commands.at:337`: `src.has_own(JsKey.str("rpcId"))` 仅检查自有属性（上游为 `'rpcId' in source`）。
