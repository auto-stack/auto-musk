# PLAN-202 独立复审报告 · `@deepseek-ai/dsh-api-gateway`（第 2/3 片）

- **裁决**：`VERDICT: PASS`
- **阻塞项**：`0`
- **非阻塞项**：`5`
- **复审对象**：`plan-202-dev @ 5514839` + `a0a163e`（`D:/autostack/.wt/musk-202/auto-musk`）
- **复审代理**：`7148c196-d275-498e-8c94-cbf7007f31a8`（只读 `self` 子代理）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）

## 复审闭环记录

首轮复审（`VERDICT: FAIL`，2 项阻塞 + 7 项非阻塞）后完成修复（`a0a163e`）并复审通过：

1. **已解决阻塞项 #1**：`UplinkDecoder` 与 `cancellableStream` 取消语义（`packages/api/gateway/src/index.at`）
   - `udec_next` 在 `closed` 前优先判 `aborted`（始终拒绝 `gw_stream_abort_failure`），包裹同步抛错并以 `pwr` + `settled` 守卫与 `abort` 监听竞态（结算时 `removeEventListener`）。
   - `cstream_next` 与 `abort` 监听竞态并在结算时移除监听；抽出 `gw_cstream_cleanup`（`done = true` → `invocation.close()` → `iterator.return?.()`）统一覆盖全部退出路径。
2. **已解决阻塞项 #2**：`consume_ok` 错误清理
   - 将 `gw_start_remote_event` / `gw_broadcast_event` / `gw_consume_pump` 包入 `try ... catch` 并复用 `gw_fail_remote_event_source`，确保同步抛错完整执行 `gw_close_remote_events`、清空 `_remoteEvents`、终止 `lifetime` 并 resolve `done`。
3. **已解决非阻塞项**：补齐 `gw_start_remote_event` / `ev_sig_abort` 取消错误 `cause`；`gw_claims_endpoint` 改为 `local.get(endpoint).tag() != TAG_UNDEFINED`；`evq_return` 移除 `abort` 监听。

## 剩余非阻塞发现

1. `udec_return()` 未主动 resolve 已挂起的 `udec_next()` 竞态 Promise（仅置 `closed = true` 并调用 `source.return?.()`）。
2. `gw_assert_json_value` 未拒绝带额外键的装饰数组或普通对象上的可枚举访问器属性。
3. `gw_method_param_names` 在原型链未命中时回退实例自有属性，`toString()` 不含 `"("` 时返回 `[]`（与 `[gaps].src_param_names` 相关）。
4. `gw_encode_runtime_extract` 省略了装箱原始值 `.valueOf()` 解包与 `Object.defineProperty(fields, '__proto__', ...)`。
5. 边角细节：`gw_prepare_invocation` 对 `request.signal` 判 `TAG_UNDEFINED` 而非 nullable；`gw_encode_rpc_result` 对 `strict` `encode()` 判 `!= TAG_UNDEFINED` 而非 `??`；`gw_assert_exact_arguments` 符号键格式化为 `"Symbol()"`。

## 核验结论

- 范围与纯净度：10 个实现文件匹配计划范围；`packages/api/gateway/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`；所有外部导入均走 `*.index.*` 桶路径。
- 锁文件与映射：`package.json`（`87119aa4`）、`src/index.ts`（`4fe26526`）与 5 份宿主测试 blob 全部匹配冻结锚点；`index.toml` `symbols=17` 并登记 `[gaps]`；`verify.py` `+55 -0`、`dsh.lock` `+37 -0`。
- 验证：`check-source 202` PASS、`check-source 201` PASS、`compare 202` PASS（`vitest=171/171 auto_cases=4 traces=8 bin_sha256=e6bc8d123dc08cad`）、`unittest` `4/4 OK`（含 5/5 变异被 `"TS vs Auto divergence"` 击杀）。
