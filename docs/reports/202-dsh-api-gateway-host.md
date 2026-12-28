# PLAN-202 交付报告 · `@deepseek-ai/dsh-api-gateway`（第 2/3 片，6/12 文件）

- **状态**：已完成并归档（2026-12-29）
- **实现提交**：`5514839` + `a0a163e`（`plan-202-dev`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **交付范围**：`packages/api/gateway/src/index.at`（第 2/3 片，6/12 源文件；剩余 6 份 `src/client/*.ts` 交接 `PLAN-203`）
- **号段**：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-163~199` 物理隔离）

## 验证结果

| 检查项 | 结果 |
|---|---|
| `check-source 202` | PASS（`manifests=397 vendor=9 symbols=17`） |
| `check-source 201` | PASS（`manifests=397 vendor=9 symbols=32`） |
| `compare 202` | PASS（`vitest=171/171 auto_cases=4 traces=8 bin_sha256=e6bc8d123dc08cad`） |
| `python -B -m unittest tests.test_dsh_202_api_gateway_host -v` | `4/4 OK`（`640.472s`，5/5 变异被 `"TS vs Auto divergence"` 击杀） |
| 纯净度 | `packages/api/gateway/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value` |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 5`，见[复审](../reviews/202-dsh-api-gateway-host.md)） |

## 关键实现与边界

1. 完整导出 `dsh_api_gateway.index.*` 桶路径（含第 1 片 `remote_error_codes`/`types`/`access`/`stream_protocol`/`stream_server` 再导出）、`TypertGatewayError`、`Config` schema（`2000`/`262144`/`'deflate'`）与 `TypertGatewayService`。
2. 对齐分发与校验全链路：`assertPeerLive` → `resolveDescriptor`（strict → withdrawn `hasSeen` → SRC 回退含 `ambiguous-endpoint`）→ `assertExactArguments` → `validateArguments` → 非 owner `call_resources` + `remoteAccess.decide`（严格先于 lookup/Context 解析）→ `encodeRpcResult`（始终保留自有键 `value`）。
3. 补齐 `UplinkDecoder` / `cancellableStream` 取消竞态与 `gw_cstream_cleanup`，以及远程事件中继（`$events`、`$events/result`、`registerRemoteEvents`、`broadcastRemoteEvent`、`startRemoteEvent`、`receiveRemoteEventResult`、`RemoteEventQueue` 与 `gw_fail_remote_event_source` 同步异常清理）。
4. **`[gaps]` 记录**：物理 Node `ws` WebSocketServer upgrade 接线（`ctx.inject(['connection', 'webServer'])`）与纯 Auto 方法无 JS `Function.prototype.toString` 源文本（支持 `__paramNames` 元数据）登记于 [`index.toml`](../../upstream/maps/packages/api/gateway/src/index.toml)。
5. **后续切片**：解锁 `PLAN-203`（`packages/api/gateway/src/client/*`，6/12 文件，收官 `@deepseek-ai/dsh-api-gateway`）。
