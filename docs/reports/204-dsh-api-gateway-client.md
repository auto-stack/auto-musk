# PLAN-204 交付报告 · `@deepseek-ai/dsh-api-gateway`（第 4/4 片，**整包闭合 12/12**）

- **状态**：已完成并归档（2026-12-29）
- **实现提交**：`d56c736`（`plan-204-dev`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **交付范围**：`packages/api/gateway/src/client/{remote_events,index}.at`（第 4/4 片，`scc_deferred_sources = []`，**整包闭合 `@deepseek-ai/dsh-api-gateway` 12/12 源文件**）
- **号段**：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-163~199` 物理隔离）

## 移植文件与上游 Blob

| Auto 实现 | 上游源 | Blob |
|---|---|---|
| `packages/api/gateway/src/client/remote_events.at` | `packages/api/gateway/src/client/remote-events.ts` | `8e5b1c22cac5f5576f3b1426d185204b2e20ada4` |
| `packages/api/gateway/src/client/index.at` | `packages/api/gateway/src/client/index.ts` | `f0d2400dc8675230fdef55ca6da53dffdd4434f0` |

## 验证结果

| 检查项 | 结果 |
|---|---|
| `check-source 201` / `202` / `203` / `204` | 全 `PASS`（`symbols=32 / 17 / 13 / 9`，`manifests=397 vendor=9`） |
| `compare 204` | `PASS`（`vitest=138/138 auto_cases=4 traces=8 bin_sha256=89ae11905c6b1798`） |
| `tests.test_dsh_204_api_gateway_client` | 全通过（`test_01`/`02`/`04` ok + `test_03` 5/5 变异被 `"TS vs Auto divergence"` 击杀，`541.522s`） |
| 差异与纯净度 | `tools/dsh/verify.py` `+50 -0`、`upstream/dsh.lock` `+28 -0`；`packages/api/gateway/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value` |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 8`，见[复审](../reviews/204-dsh-api-gateway-client.md)） |

## 关键实现与闭环

1. **`client/remote_events.at`**：实现 `ClientRemoteEvents`（`ready`/`cancel`/`emit`/`waterfall` 严格校验、双订阅独立释放、`TypertOwnedValue` 在 `promise_finally` 中释放、`undefined` 结果省去 `value` 键、`failed.signal.aborted` 优先与 `re_dispatch` 独立分发）。
2. **`client/index.at`**：完整再导出 `remote_error_codes`、`stream_client`、`remote_stream`、`snapshot_stream`、`journal_stream` 与 `remote_events`，并基于 `create_proxy` + `define_accessor` 占位 + `ctx.reflect.provide` 实现 `ClientRemoteService` 与 `RemoteNamespaceService`（`$host` 引用缓存、`$mount` 串行队列与卸载回滚——修复 `compare 204` 捕获的 `unmount_contrib` 双层包装缺陷、独立分离函数保留 `callerCtx`、null-proto `args`、`ClientStreamHandle` 与 `normalizeConnectionStream`）。
3. **`@deepseek-ai/dsh-api-gateway` 12/12 整包闭合**：`PLAN-201`（5/12）→ `PLAN-202`（6/12）→ `PLAN-203`（10/12）→ **`PLAN-204`（12/12）**。
4. **后续推进**：可继续推进 Desktop 直连关键路径下一包（`@deepseek-ai/dsh-api-remote-access`、`@deepseek-ai/dsh-util-time` 或 `packages/api/*-controller`）。
