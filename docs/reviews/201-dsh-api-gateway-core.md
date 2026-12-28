# PLAN-201 独立复审报告 · `@deepseek-ai/dsh-api-gateway`（第 1/3 片）

- **裁决**：`VERDICT: PASS`
- **阻塞项**：`0`
- **非阻塞项**：`2`
- **复审对象**：`plan-201-dev @ 2f6affc`（`D:/autostack/.wt/musk-201/auto-musk`）
- **复审代理**：`a07731b5-6c9f-4489-b249-b53594be4613`（只读 `self` 子代理）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）

## 复审闭环记录

首轮复审（`VERDICT: FAIL`，1 项阻塞 + 5 项非阻塞）后完成修复并复审通过：

1. **已解决阻塞项**：`packages/api/gateway/src/stream_server.at`
   - 移除可变共享 `lastStreamId`，`ss_mux_send_failure(conn_st, sid, err)` 改为显式 `sid Str` 参数（`mux_send_failure` 接收 `(sid, err)`）。
   - 补齐异步下行泵与生命周期：`ss_mux_is_active`、`ss_mux_cleanup_stream`、`ss_mux_end_stream`、`ss_mux_fail_stream`、`ss_mux_pump_step` 与 `mux_open_ok` / `mux_open_err` / `mux_pump_ok` / `mux_pump_err`；支持 `[Symbol.asyncIterator]()` 解包、发出 `{ type: "item", streamId, value? }` 与 `{ type: "end", streamId }`、结束/失败时向 `UplinkInbox` 写入终止错误并在 `end` / `fail` / `cancel` / `closeAll` 全路径执行 `streams.delete_own(sid)`。
   - `packages/api/gateway/tests/dsh_api_gateway_core.spec.at` 新增 `verify_stream_server_lifecycle()`（于 `case_4()` 调用），严格断言 `create_uplink_inbox`（`push`/`next`/`end`/`gateway/uplink-overflow` 违例）与 `create_mux_connection`（并发 `sA` 失败精确归属 `sA`、异步下行 `item`/`end` 泵与结束后重开 `sB` 不触发 1008）。
2. **已解决非阻塞项**：
   - `packages/api/gateway/src/types.at`：移除 `TypertRemoteEventInvocation` 多余的 `resources` 字段。
   - `packages/api/gateway/src/stream_protocol.at`：`project_remote_event_request` 在核对剩余自有键前跳过字符串键 `"agent"` 与 `"signal"`。
   - `packages/api/gateway/src/stream_server.at`：移除未使用的 `drain_microtasks` 导入。
   - 清理 `tests/__pycache__` 并干净提交至 `2f6affc`。

## 剩余非阻塞发现

1. `packages/api/gateway/src/stream_protocol.at`（`sp_val_to_str`）：`project_remote_event_rejection` 中浮点、数组与其他标签回落为 `"[object Object]"`，未覆盖全部 JS `String(reason)` 格式。
2. `packages/api/gateway/src/stream_server.at`（`mux_send_failure` 外部兜底）：仅传 1 个参数时 `sid_v` 默认为 `""`；内部调用路径均显式传 `sid`。

## 核验结论

- 范围与纯净度：18 个文件匹配计划范围；`packages/api/gateway/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`；所有外部导入均走 `*.index.*` 桶路径。
- 锁文件与映射：`package.json`（`87119aa4`）及 5 份源映射（共 `symbols=32`）全部匹配冻结锚点；`tools/dsh/verify.py` 严格 `+49 -0`（仅新增 `"201"`，`"071"` 保持 `32`），`upstream/dsh.lock` 严格 `+58 -0`（仅新增 `[leaves."201"]`）。
- 验证：`check-source 201` PASS、`compare 201` PASS（`vitest=54/54 auto_cases=4 traces=7 bin_sha256=88845200a18febc9`）、`unittest` `4/4 OK`（含 5/5 变异被 `"TS vs Auto divergence"` 击杀）。
