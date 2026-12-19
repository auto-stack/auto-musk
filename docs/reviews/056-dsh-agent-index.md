# PLAN-056 独立复审报告 · `@deepseek-ai/dsh-agent` 服务注册表、发起者异步边界与入口桶（第 2/2 片）

- **复审结论**：**`PASS`**
- **blocking_findings**：`0`
- **non_blocking_findings**：`4`
- **被审提交**：`038761e7e0e57fbc8e31e5a19e9c871d4f9c1580`（分支 `plan-056-dev`，worktree `D:/autostack/.wt/musk-056/auto-musk`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审子代理**：`PLAN-056 Independent Reviewer`（`062fc75e-ec0f-45c9-ab9f-ef7b7468c080`，只读）

## 已核验通过项

- **逐行语义审计（`packages/core/agent/src/index.at` vs `index.ts` blob `374be301803f7100b3c349ddd857178817d6eb68`）**：
  - 完整再导出 `runtime_types`、`types`、`model_selection`、`consumed_work`、`dispatch` 全部 `pub` 符号，并私有导入 `projection.turn_boundary_projection_definition`（不值导出，对齐 `export type * from './projection.ts'`）。
  - 6 项类型标记（`AgentSetupCommit`, `AgentSetup`, `CreateAgentOptions`, `ResumeAgentOptions`, `AgentHandle`, `AgentFactory`）与 `AgentRegistry` 齐全。
  - `AgentRegistry` 构造、`ctx.inject(['typert'], ...)`、`internal/status`（`FiberState.UNLOADING` + `hasLifecycleAncestor`）、LIFO 生成器副作用 `agents.initiatorLifecycle()`、`install_turn_archive_admission`、`[Service.init]()` 与 `plugin_apply` 均精确对齐。
  - `setFactory`（`symbols.original` 规范化）、`create`/`resume`（`ar_owner_ctx_of` + `get_traceable(owner_ctx, target)`）、`register`（异步生成器副作用）、`enter`/`detachEntered`/`announce`（延迟 detach 覆盖 fulfill/reject/sync throw）、`emitDisposed`（`cargs = [payload]` 与精确告警文案）、`runWithInitiator`（`promise_is_branded` + `promise_proto_then` 捕获抛错 `@@species`）均精确对齐。
- **`vendor/cordis/src/{runtime,fiber,index}.at` 增量审计（`9fe45cc..038761e`）**：
  - `als_create`, `als_get_store`, `als_disable`, `als_run` 快照克隆隔离、禁用检查、`undefined` 覆盖外层与抛错恢复正确。
  - `enqueue_microtask` 与 `promise_then_id_any` 正确捕获与恢复 `als_raw`。
  - `promise_is_branded`, `sym_species`, `promise_proto_then` 不访问 `p.then`、对非品牌接收者抛 `TypeError` 并读取 `constructor[Symbol.species]`。
- **`TAG_*` 常量、纯净度与卫生**：
  - 全部 `TAG_*` 与 `vendor/cosmokit/src/misc.at:5-19` 精确一致（`0,1,2,3,4,5,6,7,10,11,13,14,15`）。
  - `packages/core/agent/` 零 `.rs`、零 `use.rs`、零 `extern "C"`；全部跨包 `use` 严格经 `<pkg>.index.*`；7 个 `JsCallable` 类型均为 2 字段；13 个受检文件 LF-only（`0` CRLF）。
  - `upstream/dsh.lock` `[leaves."056"]` `scc_deferred_sources == []`，`index.toml` 含 `[package_imports]`，`test_dsh_056_agent_index.py` 含 2 负控 + 4 语义变异。
- **复审独立运行命令结果**：
  - `check-source 056`：`manifests=397`, `vendor=9`, `symbols=7`, `scc_deferred_sources=[]`（exit 0）
  - `check-source 026`：`manifests=397`, `vendor=9`, `symbols=8`（exit 0）
  - `check-source 027`：`manifests=397`, `vendor=9`, `symbols=37`（exit 0）
  - `compare 056`：`vitest=28/28`, `pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=70447faa86229b49`（exit 0）
  - `compare 027`：`vitest=skip(probe)`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=6dc2700679579b35`（exit 0）

## 非阻塞观察（`non_blocking_findings: 4`）

1. `packages/core/agent/src/index.at:310-330`：`ar_dispose_initiators` 在 `activeInitiatorRuns == 0` 时仍经 `promise_then(promise_resolve(undefined), ...)` 延后一微任务执行 `finalize_dispose`（上游同步进入 `disposed`；`withInitiator`/`withoutInitiator` 因 `"closing" != "active"` 仍立即拒绝）。
2. `vendor/cordis/src/runtime.at:586-599`：`promise_proto_then` 仅检查自有 `constructor` 且忽略非抛错的自定义 `@@species` 构造函数。
3. `vendor/cordis/src/runtime.at:611-659, 925-951`：legacy/custom thenable 微任务未携带 ALS 快照；`kind == 0` 微任务抛错时恢复了 `prev_als` 但未重置 `_microtask_q`/`_microtask_head`（与既有行为一致）。
4. Auto 侧 4 个探针未单独输出 `symbols.original` 规范化、`emitDisposed` 告警格式、覆写 `.then`/抛错 `@@species` 与重入自销毁轨迹（均已由上游 Vitest `28/28` 覆盖）。
