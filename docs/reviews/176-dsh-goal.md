# PLAN-176 独立复审报告：`@deepseek-ai/dsh-goal` 服务与投影入口（第 2/2 片，6/6 完整包闭合）

- **Reviewed Commits**: `0d0b65b`（首轮 `BLOCK`：1 阻塞）→ `b9a4b30`（次轮 **`PASS`**，0 阻塞）
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Reviewer**: Independent read-only reviewer (`5e72e3bb-24c6-437a-8844-35d711600937`)
- **Verdict**: **`PASS`**（0 阻塞，0 遗留问题）

## 首轮阻塞问题与修复（`b9a4b30`）
1. **阻塞项**：`packages/goal/goal/src/index.at` 的 `js_goal_service_proto()` 原先用 `JsVal.of_object()` 初始化，丢失了 `TypertRemoteService.prototype` 与 `Service.prototype` 继承链。
   - **修复**：改为 `JsVal.of_object_with_proto(gs_gp(typert_remote_service_ctor(), "prototype"))`（对齐 `JobController`），并在 TS 探针与 Auto 规格中补充 `inheritsRemoteService` 对齐校验。
2. **非阻塞项**：`gs_parse_goal_projection_state` 原先用 `seen_map = JsVal.of_object()` 判断 `seenGoalIds` 唯一性，存在原型键碰撞风险（如 `__proto__`/`constructor`/`toString`）。
   - **修复**：改为 `gs_arr_has_str(seen_out.share(), ...)`，消除原型键碰撞。

## 检查项与结论
1. **源码等价性**：`goalProjectionSchema`、`goalProjectionStateSchema`（`.strict()` 与 3 项 `superRefine`）、`applyGoalProjection`（failure 锁定、无关事件透传）、`goalProjectionDefinition`（`key: 'goal'`, `stateVersion: 6`, `wire`）、`Config` 默认 `256`、`resolveMaxGoalRounds`/`resolveObjective`/`resolveCreateGoal`/`resolveBlockReason`、`GoalService`（`TypertRemoteService` 子类、`inject: ['agents', 'sessionProjections']`、`[Service.init]` 全路径 `try/catch -> promise_reject`、基于 `same_ref` 的会话级 `runtimeStates`、`get`/`disarm`/`create`/`edit`/`pause`/`resume`/`complete`/`block`/`clear`/`remoteExportCreate`、`commit` 的 `pendingActivation` 清理与 `goal/changed`、`goal/activation-changed`、`REMOTE_METHOD_DESCRIPTOR` 含 `remoteExportCreate` → `exportName: "create"`）及完整 barrel 重导出均对齐上游。
2. **元数据、纯净度与验证证据**：
   - `source_blob=3d54ed75d6d15ff61468d0a2d6aa4109bd543311`、`test_blob=d4e1c0e68089dd0bcb983384132e26074d236343`、`package_manifest_blob=7bebc5c1e5ddd178a0a58dec7afe8e6c6180ba9c`。
   - `[leaves."176"]`（`scc_deferred_sources = []`）与 `PLAN_SPECS["176"]` 严格位于 `"201"` 之前。
   - 0 `.rs`、0 `.pyc`、0 CRLF、0 禁用 token。
   - `0d0b65b`：`check-source 176` `PASS`（`symbols=11`）、`compare 176` `PASS`（`vitest=36/36`, `auto_cases=3`, `traces=6`, `bin_sha256=141826a854cd78eb`）、`tests.test_dsh_176_goal` `4/4 OK`（`984.911s`，5/5 变异被 `"TS vs Auto divergence"` 击杀）。
   - `b9a4b30`：`test_01_check_source_and_purity` + `test_04_compare_parity` `2/2 OK`（`191.059s`，含 `inheritsRemoteService` 双端对齐；5 个变异锚点未变）。
