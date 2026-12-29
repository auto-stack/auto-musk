# PLAN-203 独立复审报告 · `@deepseek-ai/dsh-api-gateway`（第 3/4 片）

- **裁决**：`VERDICT: PASS`
- **阻塞项**：`0`
- **非阻塞项**：`3`
- **复审对象**：`plan-203-dev @ 29bb8ab`（`D:/autostack/.wt/musk-203/auto-musk`）
- **复审代理**：`ec4bb5c4-31bb-48d6-b79c-9cf333c5559a`（只读 `self` 子代理）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）

## 复审闭环记录

首轮复审（`VERDICT: FAIL`，1 项阻塞 + 6 项非阻塞）后完成修复并提交 `29bb8ab`，Round 2 复审通过：

1. **已解决阻塞项 #1**：`packages/api/gateway/src/client/stream_client.at`（`sock_on_open`，L777–L794）在 socket 打开时清空 `mst.keepAlive` 并调用 `resolveKa`，对齐上游 `connect()` 完成语义，避免 `mux.close()` / `mux.reconnect()` / 断链后 `mux.start()` 永久挂起。
2. **已补齐探针断言**：`tools/dsh/probes/dsh-api-gateway-client-streams.ts`（`case_1`）与 `packages/api/gateway/tests/dsh_api_gateway_client_streams.spec.at`（`case_1`，L479–L495）新增 `closeOk` 断言验证 `mux.close()` 正常结算。
3. **已解决非阻塞项**：
   - `stream_client.at`（`sc_maintain`，L407–L424）：包裹 `openSocket` 同步异常并拒绝匹配 revision 的 waiters。
   - `stream_client.at`（`sc_pump_release`，L569–L574）：`try/catch` 包裹 `it.return()`。
   - `stream_client.at`（`pump_err`，L882–L887）：以 `!stopping` 守卫 `sc_inbox_fail`。
   - `snapshot_stream.at`（`dispose`，L131）与 `journal_stream.at`（`dispose`，L575）：将拒绝处理器改为 `JsVal.of_undefined()`，不再吞掉 `stream.dispose()` 拒绝。
   - `journal_stream.at`（`prepend`，L494–L505）：包裹 `hooks.readPage` 同步异常并返回 `promise_reject(rerr)`。

## 剩余非阻塞发现

1. `stream_client.at`（`sc_maintain`，L426）：已结算的 close Promise 未从 `socketClosures` 中清理（长会话多次重连会持续增长）。
2. `stream_client.at`（`sc_maintain`，L416–L423）：`openSocket` 同步异常总是重新包装为新的 `RemoteStreamCarrierError`，且置 `failure` / 拒绝 waiters 前未检查 `!running`。
3. `remote_stream.at`（`read_after_step`、`rs_handle_gen_error`、`rs_terminal_failure`）：`options.ended(accepted)` / `options.carrierFailed(err)` 未包裹 `try/catch`，且非对象/非字符串/非整数异常回退为 `"[object Object]"`。

## 核验结论

- 范围与纯净度：15 个变更文件（`+4231`）；`packages/api/gateway/` 共 14 文件，零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`。
- 差异与映射：`tools/dsh/verify.py` `+50 -0`、`upstream/dsh.lock` `+47 -0`；4 份映射 `symbols=13`。
- 验证回执：`check-source 203` PASS（`symbols=13`）、`check-source 202` PASS（`symbols=17`）、`compare 203` PASS（`vitest=50/50 auto_cases=4 traces=8 bin_sha256=ef1b35884f46a003`）、`unittest` `4/4 OK`（`1882.762s`，5/5 变异被 `"TS vs Auto divergence"` 击杀）。
