# PLAN-175 独立复审报告：`@deepseek-ai/dsh-goal` 核心层（第 1/2 片）

- **Reviewed Commit**: `10cf07e`（首轮 **`PASS`**，0 阻塞）
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Reviewer**: Independent read-only reviewer (`b5034d17-0853-4689-b12b-b180d54c2181`)
- **Verdict**: **`PASS`**（0 阻塞问题）

## 检查项与结论
1. **源码等价性**：
   - `runtime.at`：`GOAL_CHANGE_VERSION = 1`、`goal_id`、`js_goal_error_proto()`（继承 `js_harness_error_proto()`，`name = "GoalError"`）、`create_goal_error(message, code)`、`GoalErrorCtorCb` / `js_goal_error_ctor`。
   - `types.at`、`domain.at`、`client.at`：完整类型标记与重导出，与上游 TS 类型表面一致（`GoalIdType` 避免与 `runtime.goal_id` 重名）。
   - `fold.at`：`fd_is_record` 严格排除 `null`/`undefined`/数组/原始值/函数；`fd_safe_int_val` 排除 `NaN`/`±Inf`/非整数/越界并规范化 `-0`；`fd_is_lower_kebab_case` 匹配 `/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/`；`decode_goal_change`、`goal_change_ref`、`fd_goal_source`、`fd_validate_snapshot_transition`、`apply_goal_change`、`apply_goal_event`、`fold_goal`（含 `seenGoalIds` 复用校验、阶段与 `blockedReason` 相等检查、`clear` 墓碑与浅拷贝分离）均与上游一致。
2. **元数据、隔离与验证证据**：
   - 5 份 symbol map 的 blob SHA 全部与 `9c2670d3` 精确匹配，符号总数 `21`（6+6+0+3+6）。
   - 0 `.rs`、0 `.pyc`、0 CRLF、0 禁用 token（`use.rs`, `extern "C"`, `prop_own_value`）。
   - `[leaves."175"]`（`scc_deferred_sources = ["packages/goal/goal/src/index.ts"]`）与 `PLAN_SPECS["175"]` 严格位于 `"201"` 之前。
   - `check-source 175`: `PASS`（`manifests=397 vendor=9 symbols=21`）；`compare 175`: `PASS`（`vitest=8/8`, `auto_cases=3`, `traces=6`, `bin_sha256=bbdba4395a57e404`）；`test_02` OK、`test_04` OK、`test_01`+`test_03` `2/2 OK`（`825.048s`，5/5 变异被 `"TS vs Auto divergence"` 击杀）。

## 非阻塞备注（6 项，留待 `PLAN-176` 参考）
1. `fold.at` `fd_num_str(ver_v)` 对非数字非法版本输出 `"undefined"`（仅影响非法输入诊断文本）。
2. `fold.at` `fd_same_blocked_reason` 仅比对 `.code` 与 `.message`。
3. `fold.at` `fold_goal` 对非数组 `events` 返回 `{ roundsStarted: 0 }`。
4. `fold.at` `fd_trim_str` 在 `PLAN-176` 中可补充多字节 UTF-8 空白用例。
5. `runtime.at` `create_goal_error` 通过 `err.set_str("name", ...)` 设置 `name`。
6. `PLAN-176` 需在 `projection.ts` / `index.ts` 的 `stateSchema` 中校验 `roundsStarted <= maxGoalRounds`、`createdAt`/`updatedAt` 与 `seenGoalIds` 覆盖。
