# PLAN-201 交付报告 · `@deepseek-ai/dsh-api-gateway`（第 1/3 片，5/12 文件）

- **状态**：已完成并归档（2026-12-28）
- **实现提交**：`2f6affc`（`plan-201-dev`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **交付范围**：`packages/api/gateway/`（5/12 源文件：`remote_error_codes.at`、`types.at`、`access.at`、`stream_protocol.at`、`stream_server.at`；剩余 7 文件推迟至 `PLAN-202` / `PLAN-203`）
- **号段**：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-163~199` 物理隔离）

## 验证结果

| 检查项 | 结果 |
|---|---|
| `check-source 201` | PASS（`manifests=397 vendor=9 symbols=32`） |
| `compare 201` | PASS（`vitest=54/54 auto_cases=4 traces=7 bin_sha256=88845200a18febc9`） |
| `python -B -m unittest tests.test_dsh_201_api_gateway_core -v` | `4/4 OK`（`954.220s`，5/5 变异被 `"TS vs Auto divergence"` 击杀） |
| 纯净度 | `packages/api/gateway/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value` |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 2`，见[复审](../reviews/201-dsh-api-gateway-core.md)） |

## 关键实现与边界

1. `remote_error_codes.at` / `types.at` / `access.at`：逐字保留全部 21 个错误码、冻结类型契约、`call_resources`（Context receiver → lookup 参数顺序、默认字段回退与 reader 覆写保序）、`event_resources`（`undefined` 判无效）与冻结 `GLOBAL`。
2. `stream_protocol.at`：完整移植流帧常量、帧/事件结果校验、请求投影（跳过 `"agent"`/`"signal"` 后核对自有键）、拒绝投影与还原；修正 `new_error_with_stack(message, stack_str)` 参数序。
3. `stream_server.at`：基于可注入 socket 接缝实现 `reject_remote_stream_upgrade`、`create_uplink_inbox`（字节上限/违例回调/单消费者/幂等关闭）与 `create_mux_connection`（显式 `streamId` 错误归属、异步下行 `item`/`end` 泵、`streams.delete_own(sid)` 全路径清理）。
4. **`[gaps]` 记录**：物理 Node `ws` WebSocketServer TCP / zlib `permessage-deflate` / 心跳承载（`node:http`、`node:stream`、`ws`）位于纯 Auto 标准库之外，已登记在 [`stream-server.toml`](../../upstream/maps/packages/api/gateway/src/stream-server.toml) 并由上游 Vitest `stream-server.host.spec.ts` 覆盖。
5. **后续切片**：解锁 `PLAN-202`（`packages/api/gateway/src/index.ts`，第 2/3 片）与 `PLAN-203`（`packages/api/gateway/src/client/*`，第 3/3 片）。
