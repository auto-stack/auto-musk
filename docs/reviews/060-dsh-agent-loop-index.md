# PLAN-060 独立复审报告 · `@deepseek-ai/dsh-agent-loop` 驱动循环 `ReactLoopAgent`、`AgentLoop` 服务与入口桶（第 2/2 片）

- **复审结论**：**`PASS`**（第 2 轮独立复审；第 1 轮发现 2 项阻塞问题，已在 `ed1e965` 修复并通过复验）
- **blocking_findings**：`0`（R1: `2` → R2: `0`）
- **non_blocking_findings**：R1 `5`（其中 `#1`/`#2`/`#5` 已在 `ed1e965` 一并修复）→ R2 `3`（低影响非阻塞记录）
- **被审提交**：基线 `2983256` + R2 修复 `ed1e965`（分支 `plan-060-dev`，worktree `D:/autostack/.wt/musk-060/auto-musk`，基于 `main` @ `b6b3b3a`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审子代理**：
  - R1：`PLAN-060 Independent Reviewer`（`e3e44c73-5aac-4f63-9077-0817248e2214`，只读，`VERDICT: FAIL`，`blocking_findings: 2`，`non_blocking_findings: 5`）
  - R2：`PLAN-060 Independent Reviewer R2`（`a844e20a-a51a-44b4-9dea-7666edd10657`，只读，`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 3`）

## R1 阻塞问题与 R2 修复核验

1. **`packages/core/agent-loop/src/agent.at:1748-1769`**：`turn_after_pre_step` 中 `render_prompt(...)` 与 `ag_step_attempt(sctx)` 在 `try/catch` 内同步抛错时，原先仅释放 `tool_set` 并重抛，跳过了 `stopRec()`、`ToolCallRecovery` 与 `step/end`，可能泄漏 `session/event` 监听器并留下未闭合的 `step/start`。
   - **修复（`ed1e965`）**：在进入 `try` 前将 `stopRec` 初始化为 `undefined`；当 `threw` 为真且 `stopRec` 已注册为函数时，令 `step_p = promise_reject(err_val)` 流经 `turn_step_err`（执行 `stopRec()`、`ToolCallRecovery` + `ag_append_tool_recovery`、`step/end` 与 `curToolSet.dispose()`）；若尚未注册 `stopRec`，则释放 `tool_set` 并原样重抛。
2. **`packages/core/agent-loop/src/agent.at:1787-1795` & `1817-1823`**：`turn_step_ok` 与 `turn_step_err` 若 `stopRec()` 或 `session.append('step/end', ...)` 抛错，会跳过 `curToolSet.dispose()`。
   - **修复（`ed1e965`）**：在两个分支均以 `try/catch` 包裹 `stopRec()`、`ToolCallRecovery`（仅 `turn_step_err`）与 `step/end` 追加，无条件调用 `curToolSet.dispose()` 后按优先级重抛（`fin_err` / `fin_err2` → `rec_err` → `err`）。
- **一并修复的 R1 非阻塞项**：
  - `index.at` `td_detach`（`#1`）：`detachAgent()`/`detachSession()` 包裹 `try/catch`，无条件执行 `untrack()` 并收集错误至 `tdFailures`。
  - `index.at` `init_unfollow_all`（`#2`）：先清空 `unfollowOwner`/`unfollowScope`，再各自包裹 `try/catch` 推进 `ps`。
  - `agent_loop_index.spec.at` `on_stopping_inject`（`#5`）：移除死分支 `sent_v.tag() == TAG_INT`。

## 已核验通过项

- **上游指纹与延迟集合**：`agent.ts`（`7ec43dd1…`）、`index.ts`（`bda53c3b…`）、`loop.spec.ts`（`8fe1bf1c…`）与 `package.json`（`7f1eaa82…`）均与冻结 RC5 精确一致；`scc_deferred_sources = []`（闭合 `6/6`）。
- **语义对齐**：
  - `agent.at`：请求头/上下文更新与 diff、工具更新 diff（`has_tool_upd`）、不可变 `provider`/`model`/`reasoningEffort` 守卫、重试与错误链（`stream_fail` 传回 `s_err`）、`whenIdle`/`runMaintenance`/取消与 `AgentProxy` 实时只读 `status` getter、`step/start`–`step/end` 与 `toolSet.dispose()` 清理完整对齐上游。
  - `index.at`：导出面精确对齐上游 `index.ts`；`validateConfiguredAgents`、`applyLauncherIdentities`、`assertAgentOptions`、`FactoryOwnership`、`init_scope_effect`/`init_scope_cleanup`（LIFO 延迟清理）、`resume_owner_abort`、`unfollowOwner`/`unfollowScope` 防重入清空、`init_maint_body` 异常路由经 `init_maint_err` + `init_maint_fin`、`restoreOrCreateConfigured` 与错误聚合完整对齐上游。
- **纯净度与约定**：零 `.rs`、零 `use.rs`、零 `extern "C"`、零 CRLF；`src/*.at` 128 条跨包 `use` 均严格走 `<pkg>.index.*`；全部 6 个 `JsCallable` 类型均为 2 字段；精确 `TAG_*` 常量；`verify.py` 的 `auto_rt_budget` 严格仅限 `PLAN_SPECS["060"] = 33_554_432`（其余计划保持默认 `16_777_216`）。
- **已核验收据（只读）**：
  - `cmp060_r2`（`ed1e965`，`110/110` `auto_consumed_files` 哈希逐位匹配）：`exits` 全 `0`、`vitest=479/480`（`passed=479, failed=0, pending=1`）、`type_probe=0`、`auto_cases=4 == ts_cases=4`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`、`auto_rt_budget=33554432`、`binary_sha256=ab3429b8f9c8c7ef9f85b44528f2a56f9940c965f3957ed102c2f557ac1001e9`、`ts_resolved_imports` 命中全部 `6/6` `packages/core/agent-loop/src/*.ts`。
  - `tests/test_dsh_060_agent_loop_index.py`（基线 `2983256`）：`test_02` / `test_03`（4 项语义变异全杀）PASS，修正 `neg2` 后 `test_01` PASS；合入后将在 `main` 全量重跑 `3/3 OK` 覆盖 `ed1e965`。
  - 跨期回归（基线 `2983256`）：`test_dsh_059_agent_loop_core.py`（`3/3 OK`）、`test_dsh_011_verify_contract.py`（`4/4 OK`）、`058`（`208/208`）、`056`（`28/28`）、`054`（`18/18`）、`053`（`81/81`）、`052`（`475/475`）、`049`（`87/87`）、`048`（`139/139`）、`043`（`60/60`）、`027`（`skip(probe)`）全绿。

## 非阻塞观察（R2 `non_blocking_findings`）

1. `packages/core/agent-loop/src/agent.at:1819-1839`：`turn_step_err` 中 `stopRec()` 位于 `ag_append_tool_recovery` 之前的同一 `try` 内（上游位于工具恢复后的 `finally`）；若 `stopRec()` 本身抛错将跳过工具恢复与 `step/end`（`curToolSet.dispose()` 仍会执行并重抛 `fin_err2`）。
2. `packages/core/agent-loop/src/index.at:1223-1226`：`td_detach` 中 `dt_err` 并入 `tdFailures` 经 `al_throw_collected_failures` 重抛，上游则直接从 `try { ... } finally { untrack() }` 抛出而优先于 `throwCollectedFailures`。
3. `packages/core/agent-loop/src/index.at:1120`：`init_unfollow_all` 沿用 `al_promise_all_settled(ps)`（上游使用 `Promise.all` 在拒绝时整体拒绝）。
