# PLAN-211 独立复审报告 · `@deepseek-ai/dsh-api-workspace-controller` 客户端模型、服务与重连流（第 2/2 片，整包闭合 10/10）

- **最终裁决**：`VERDICT: PASS`（Round 1 一次通过）
- **阻塞项**：`0`
- **非阻塞项**：`5`
- **复审对象**：`plan-211-dev @ 47754617721dfdfdf15a496576805aefce21b5f1`
- **复审代理**：`fcbfd200-57f8-449b-9cdb-e97c69fb375e`（只读 `self` 子代理）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）

## 逐文件核验摘要

- **`src/client/model.at`**（对照 `model.ts` blob `779ffb16163d72fb98558af1116d6a543f831b3b`）：20 项公开方法、初始快照（`loading`/`pending`/`null`）、微任务合并与 `delete` 立即冲刷取消 `notificationGeneration`、`removedIds` 墓碑与 `cm_install_views` 过滤（重复 ID 保留首次插入顺序并覆盖值，匹配 JS `Map`）、`cm_install_order` 稳定插入排序 + `committedOrder` + `!ok` 回滚、`archive_res` 过滤 `pinnedSessionIds`、`replaceBaseline` 递增全部 3 个代数计数器、`handleCarrierFailure` 保留投影、`handleStreamFailure` 非 `RemoteError` 原值重抛、`subscribe` 去重与 `arr_splice_remove_one` 解绑、`promise_then` 透传 rejection 全部一致。
- **`src/client/service.at`**（对照 `service.ts` blob `637cc4e57ab3acde119e0f42ebdb7767f23289e1`）：`WorkspaceCreateError`（`name="WorkspaceCreateError"`、`"workspace create failed: <code>: <message>"`）、`WorkspaceArchiveError`（`name="WorkspaceArchiveError"`、`"workspace session archive failed: <code>: <message>"`）、全部命令错误前缀（`rename`/`delete`/`reorder`/`session unarchive`/`session pin`/`session unpin`/`move`）、`Service.define_subclass` + `Service.construct` 与 `ctor.prototype`/`proto.constructor` 属性描述符全部一致。
- **`src/client/index.at`**（对照 `index.ts` blob `3bbf4670a0d3dce459bd566d47b7b501e20f81f0`）：`client_inject` 返回 `["remote", "remote.workspace"]`、`create_workspace_state_stream`（`name`/`open`/`ended` 区分 `RemoteStreamCarrierError` 与普通 `Error`/可选 `carrierFailed`/`isSnapshot`/`replace`/`update`/`failed`）、`ci_accept_increment` 详尽分支与 `"unreachable Workspace increment: " + js_json_stringify(frame)`、`apply` 调 `control.start()` 并注册 `ctx.effect` 清理回调返回 `control.dispose()` 全部一致。
- **元数据、纯净度与变异**：6 项上游 git blob SHA 核对逐字吻合；`[leaves."211"]` 含 2 项 `scc_peer_sources` 且 `scc_deferred_sources = []`，整包 10/10 闭合；3 份映射（`model.toml`/`service.toml`/`index.toml` 各 5/5 符号）与全部 `types.at` 再导出对齐；`verify.py` 中 `"210"` 仅新增 `dsh_client_store` 且未触碰无关计划；TS probe 与 Auto spec 全 4 用例 / 8 轨迹字段等价（含 `w1TitleAfterStale` 与 `c4_next` `generation: 0` + `fiber.effect`）；8/8 变异锚点唯一且有意义；零 `.rs`/CRLF/`use.rs`/`extern "C"`/`prop_own_value`/junction/`.am`；`wt-guard.ps1` `clean`。

## 验证回执（`4775461`）

- `check-source 210`：`PASS plan=210 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=37`（复审独立复验 PASS）
- `check-source 211`：`PASS plan=211 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=15`
- `compare 211`：`PASS plan=211 vitest=38/38 auto_cases=4 traces=8 bin_sha256=a2360ef9b1dfa750`（`case_1` 增加 `w1TitleAfterStale` 前）
- `tests.test_dsh_211_api_workspace_controller_client`：`Ran 4 tests in 2024.594s — OK`（`case_1` 增加 `w1TitleAfterStale` 后，`test_01`/`test_02`/`test_03` 8/8 变异击杀/`test_04` 全通过）

## 非阻塞发现（5）

1. `packages/api/workspace-controller/src/client/index.at:19-20` vs `client/index.ts:14,18`：`ClientWorkspaceModel` 与 `WorkspaceController` 为私有 `use` 而非 `pub use` 再导出（`WorkspaceArchiveError`/`WorkspaceCreateError` 已 `pub use`）；调用方可直接从 `client.model`/`client.service` 导入，且 `index.toml` 仅映射 5 个自有符号。
2. `packages/api/workspace-controller/src/client/model.at:318-323` vs `client/model.ts:390`：复用已有 `ws_parse_iso_ms`（`packages/workspace/workspace/src/paths.at:152`），非法日期字符串返回 `0.0d` 而非 `NaN`；合法 ISO-8601 与双非法场景等价，仅单边非法且另一边晚于 1970 时与 JS `NaN < cur_ms` 不同。
3. `packages/api/workspace-controller/src/client/service.at:253,280-284,89-97` vs `client/service.ts:125-127,158,190`：方法读取 `this.list` 而非独立私有 `this.model`；`archiveSession` 通过 `is_nullable` 一并归一化 `null`/`undefined`；`cs_failure_msg` 对非字符串 `code`/`message` 回退 `""`。
4. `packages/api/workspace-controller/src/client/model.at:296,349` vs `client/model.ts:80`：`removedIds` 用普通对象配合 `find_own_entry_slot`（安全防 `toString`/`constructor`/`hasOwnProperty`），仅与 `Set` 在字面量 `"__proto__"` 上不同（宿主 Workspace ID 不可达）。
5. `tools/dsh/probes/dsh-api-workspace-controller-client.ts` 与 `packages/api/workspace-controller/tests/dsh_api_workspace_controller_client.spec.at`（`case_2`）：`order_res` 失败回滚、`initializeDefault` 错误拒绝及省略锚点追加分支已如实实现，但未被 4 组探针直接断言。（`docs/plans/211-dsh-api-workspace-controller-client.md:3` 已在归档提交中更新状态。）
