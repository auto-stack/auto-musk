# PLAN-203 交付报告 · `@deepseek-ai/dsh-api-gateway`（第 3/4 片，10/12 文件）

- **状态**：已完成并归档（2026-12-29）
- **实现提交**：`29bb8ab`（`plan-203-dev`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **交付范围**：`packages/api/gateway/src/client/{stream_client,remote_stream,snapshot_stream,journal_stream}.at`（第 3/4 片，累计 10/12 源文件；剩余 2 份 `src/client/{remote-events,index}.ts` 交接 `PLAN-204` 收官）
- **号段**：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-163~199` 物理隔离）

## 移植文件与上游 Blob

| Auto 实现 | 上游源 | Blob |
|---|---|---|
| `packages/api/gateway/src/client/stream_client.at` | `packages/api/gateway/src/client/stream-client.ts` | `0ada6c4055905b38b56a417c50643ae3ad2b3a14` |
| `packages/api/gateway/src/client/remote_stream.at` | `packages/api/gateway/src/client/remote-stream.ts` | `00b398afd71d33941c63dead6a799887b7e63b99` |
| `packages/api/gateway/src/client/snapshot_stream.at` | `packages/api/gateway/src/client/snapshot-stream.ts` | `bc822b28c99738d7fa2c0db4f492e31c01d52b26` |
| `packages/api/gateway/src/client/journal_stream.at` | `packages/api/gateway/src/client/journal-stream.ts` | `ab013abdf3555f61e11f6a9c12c76f9996fa7a4c` |

## 验证结果

| 检查项 | 结果 |
|---|---|
| `check-source 203` | PASS（`manifests=397 vendor=9 symbols=13`） |
| `check-source 202` | PASS（`manifests=397 vendor=9 symbols=17`） |
| `compare 203` | PASS（`vitest=50/50 auto_cases=4 traces=8 bin_sha256=ef1b35884f46a003`） |
| `python -B -m unittest tests.test_dsh_203_api_gateway_client_streams -v` | `4/4 OK`（`1882.762s`，5/5 变异被 `"TS vs Auto divergence"` 击杀） |
| 差异与纯净度 | `tools/dsh/verify.py` `+50 -0`、`upstream/dsh.lock` `+47 -0`；`packages/api/gateway/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value` |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 3`，见[复审](../reviews/203-dsh-api-gateway-client-streams.md)） |

## 关键实现与边界

1. **`stream_client.at`**：实现 `RemoteStreamCarrierError`、`StreamInbox`、`ClientUplinkQueue` 与 `RemoteStreamMuxClient`（含 `sock_on_open` 清空 `keepAlive` 并触发 `resolveKa`、`sc_maintain` 同步 `openSocket` 异常捕获、`sc_pump_release` `try/catch`、`pump_err` `!stopping` 守卫）。浏览器默认 `new WebSocket(remoteStreamUrl())` 回退登记于 [`stream-client.toml`](../../upstream/maps/packages/api/gateway/src/client/stream-client.toml) `[gaps]`。
2. **`remote_stream.at`**：实现远端流控制/重试状态机，对错误终态与载体失败进行对齐。
3. **`snapshot_stream.at` / `journal_stream.at`**：实现快照前置/重复校验、日志游标恢复与分页前插（含 `dispose` 拒绝传播与 `prepend` 同步异常捕获）。
4. **后续切片**：解锁 `PLAN-204`（`packages/api/gateway/src/client/{remote-events,index}.ts`，完成 `@deepseek-ai/dsh-api-gateway` 12/12 收官）。
