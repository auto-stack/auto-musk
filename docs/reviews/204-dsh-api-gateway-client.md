# PLAN-204 独立复审报告 · `@deepseek-ai/dsh-api-gateway`（第 4/4 片，**整包闭合 12/12**）

- **裁决**：`VERDICT: PASS`
- **阻塞项**：`0`
- **非阻塞项**：`8`
- **复审对象**：`plan-204-dev @ d56c736`（`D:/autostack/.wt/musk-204/auto-musk`）
- **复审代理**：`3f10b41f-d865-4096-a265-f4c72ec07dcf`（只读 `self` 子代理）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）

## 核验结论

- 范围与差异：`git diff --stat fdcbce3..d56c736` 共 11 个文件（`+4543 -0`），`tools/dsh/verify.py` `+50 -0`、`upstream/dsh.lock` `+28 -0`，零改动其他计划。
- 整包闭合与锁文件：12/12 份上游 `packages/api/gateway/src/**` 均具对应 `.at` 实现与 `upstream/maps/packages/api/gateway/src/**/*.toml` 映射，`scc_deferred_sources = []`。`client/index.ts`（`f0d2400d`）、`client/remote-events.ts`（`8e5b1c22`）、`package.json`（`87119aa4`）、`gateway.client.spec.ts`（`3807baee`）、`authenticated-node.client.spec.ts`（`efc7fc39`）均匹配冻结锚点。
- 纯净度与 Auto 安全：`packages/api/gateway/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`；零 `!fn().method()` 误用；所有 `.as_bool()` / `.as_int()` / `.as_str()` 均已守卫或仅用于内部已校验字段；`own_keys()` 含字符串与符号键，对齐 `Reflect.ownKeys`。
- 核心语义对齐：`carrierFailure`/`cancelledFailure`/`isRemoteFailure`/`inject`、`ClientRemoteService`（`$host` 引用缓存、`$stream`/`$on` 守卫、`$mount` 归属与串行队列、strict/scope/冲突校验与回滚）、`RemoteNamespaceService`（Proxy trap 捕获 `callerCtx` 与 null-proto `args`）、`ClientStreamHandle` 与 `normalizeConnectionStream`、`ClientRemoteEvents`（`ready`/`cancel`/`emit`/`waterfall` 校验、`TypertOwnedValue` `finally` 释放、`undefined` 结果省去 `value` 键、`failed.signal.aborted` 优先）。
- 验证回执：`check-source 201–204` 全 `PASS`、`compare 204` PASS（`vitest=138/138 auto_cases=4 traces=8 bin_sha256=89ae11905c6b1798`）、`tests.test_dsh_204_api_gateway_client` 全通过（`test_01`/`02`/`04` + 修复第 5 项锚点后 `test_03` 5/5 变异被 `"TS vs Auto divergence"` 击杀）。

## 非阻塞发现（8）

1. `client/remote_events.at:315-320, 907`：`re_report_error` 依赖默认 `undefined` 的 `st.onError`，未接 `console.error(...)`。
2. `client/remote_events.at:523-527`：`re_pump_finish` 提前退出循环时未调用 `iter.return()`。
3. `client/index.at:673-683, 1510-1514`：`ci_normalize_conn_stream` 与 `norm_next` 未包裹同步抛错。
4. `client/index.at:1468-1476`：`cs_iter_return` 在迭代启动后仅调用一次 `downlink.return?.()`（启动前与上游一致）。
5. `client/index.at:152-177`：`ci_is_error_obj` 按 `name`/`message` 鸭子类型判定，`ci_err_msg` 未格式化浮点数。
6. `client/index.at:460`：`ci_install_methods` 回滚以 `throw_plain_error("Error", ...)` 重抛，丢失原始错误类/栈。
7. `client/index.at:895, 1085, 1568`：内部映射表（`direct`/`scoped`/`groups`/`namespaces`）使用普通对象而非 null-proto。
8. `client/index.at:1276-1278, 1325`：`mount_rollback_rem`/`ns_plugin_err` 在清理拒绝时保留原始错误而非让清理错误覆盖。
（另：`remote_events.at:472-481` 在缺少 `ownerCtx.typert` 时安全返回 `undefined`。）
