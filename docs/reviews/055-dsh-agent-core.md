# PLAN-055 独立复审报告 · `@deepseek-ai/dsh-agent` 类型、消费统计、归档准入、派发器、边界投影与模型选择（第 1/2 片）

- **复审结论**：**`PASS`**
- **blocking_findings**：`0`
- **non_blocking_findings**：`6`
- **被审提交**：`8e43e4b`（分支 `plan-055-dev`，worktree `D:/autostack/.wt/musk-055/auto-musk`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审子代理**：`PLAN-055 Independent Reviewer`（`a6f65695-a384-4e90-9c45-2bdf6d4dbbc5`，只读）

## 已核验通过项

- **逐行语义审计（7/8 源文件 vs 固定 RC5；`index.ts` 推迟至 `PLAN-056`）**：
  - `types.at` vs `types.ts`（`06d2c88ab1e5ada455214555aaae542077caa571`）：纯类型声明，7 项类型标记与 `types.toml` 精确对齐。
  - `runtime_types.at` vs `runtime-types.ts`（`7012dfdf50b7c78b07697fbe0cdc9defec7bb957`）：纯类型声明，9 项类型标记与 `runtime-types.toml` 精确对齐。
  - `archive_admission.at` vs `archive-admission.ts`（`583216b1266cfd7e04fe3ae9ec2555f29fdf9987`）：`status === "running"` 在 `await next()` 前采样、仅运行中前置 `{ kind: "turn" }`、`workspace/session-stop` 以 `{ kind: "user" }` 取消（无 `keepInbox`）。
  - `consumed_work.at` vs `consumed-work.ts`（`55da0dbb5e716a68a664a5d8f1ac89f66f83232c`）：`accountsForClaim`、`turn/start`、`step/start`、`agent/inbox/spliced`、`turn/end` 及缺失 `end` 语义均精确对齐。
  - `dispatch.at` vs `dispatch.ts`（`03fd952ac554c3ce4cc6dd94252195e8304f6d46`）：`agent_carrier`、`agent_events`、`emit_agent_event`、`assemble_context_for`、主体覆盖、同步抛错与异步拒绝逐监听隔离告警均精确对齐；已核验 `cargs = [fused.share()]` 与 `vendor/cordis/src/runtime.at:4243-4256, 4797-4810` 及上游 Cordis `_resolve` 一致。
  - `projection.at` vs `projection.ts`（`a3414561c5bb6a1433e95627b55200c5d6e5c167`）：`key: "turnBoundary"`、`stateVersion: 2`、`init`、`apply`、非负安全整数校验及 `dsh_brand.index.{brand_int,brand_number}` 均精确对齐。
  - `model_selection.at` vs `model-selection.ts`（`81a3019266342a0d23c98bf34287c1871d3f4e0c`）：`key: "modelSelection"`、`stateVersion: 3`、`.exactOptional()`、`adapterDefaults.reasoningEffort === true` 省略、同引用复用、`wire.view`、`AgentModel` 游离读写、`install_model_selection` `{ prepend: true }` 与切换提示文案（含 `→` U+2192）均精确对齐。
- **`TAG_*` 常量核验**：全部模块与测试均精确对齐 `vendor/cosmokit/src/misc.at:5-19`（`0,1,2,3,4,5,6,7,8,10,11,13,14,15`）。
- **纯净度与仓库卫生**：`packages/core/agent/` 零 `.rs`、零 `use.rs`、零 `extern "C"`；全部跨包 `use` 严格经 `<pkg>.index.*`；5 个 `JsCallable` 类型（`ArchiveCb`, `DispatchCb`, `ModelSelCb`, `TurnProjCb`, `SpecCb`）均为 2 字段；全部 23 个受检文件 LF-only（`0` CRLF）。
- **复审独立运行命令结果**：
  - `check-source 055`：`check-source PASS plan=055 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=30`（`scc_deferred_sources == ["packages/core/agent/src/index.ts"]`，exit 0）
  - `compare 055`：`compare PASS plan=055 vitest=22/22 auto_cases=4 traces=8 bin_sha256=cdc30bab7a3c938a`（`pending=0`, `type_probe=0`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`，exit 0）

## 非阻塞观察（`non_blocking_findings: 6`）

1. **NB-1**：`upstream/maps/packages/core/agent/src/consumed-work.toml:31` 仍列出已内联移除的 `cw_set_has` 条目。
2. **NB-2**：`packages/core/agent/src/consumed_work.at:113-133` 在 `turn/end` 时总是同时从 `stepped` 和 `claimed` 移除 `end_t`（上游 `||` 短路）；对单调 turn 编号等价。
3. **NB-3**：`packages/core/agent/src/dispatch.at:96-106` 的 `dp_err_str` 对缺少字符串 `name`/`message` 的普通对象返回 `"Error"` 而非 `"[object Object]"`。
4. **NB-4**：`packages/core/agent/src/archive_admission.at:58` 与 `packages/core/agent/src/model_selection.at:325` 未用 `try/catch` 将 `next()` 的同步抛错转换为 rejected Promise。
5. **NB-5**：`packages/core/agent/src/model_selection.at:89-92, 350`：`ms_same_selection` 将缺失/非字符串 `provider`/`model` 映射为 `""`；`pre_step_after` 仅检查 `TAG_INT == 1` 未覆盖 `TAG_FLOAT` `1.0`。
6. **NB-6**：`packages/core/agent/src/archive_admission.at:74-80`：`activity_after` 在 `rest` 非数组时返回 `[{ kind: "turn" }]` 而非抛出 `TypeError`。
