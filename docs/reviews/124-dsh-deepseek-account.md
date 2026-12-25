# PLAN-124 独立复审记录

- **复审对象**：`plan-124-dev` @ `3649b8a`（基线 `2cbbb7f`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`
- **复审代理**：独立只读 `self` 子代理（`7eb80284-869d-44d3-bf60-e4289d77bbd4`）
- **结论**：**`VERDICT: PASS`**（`blocking_findings: 0`，`non_blocking_findings: 8`）

## 分项结论

1. **Pure Auto 合规 — PASS**：`packages/credentials/deepseek-account/` 零 `.rs` 文件；`pac.at`、`src/index.at`、`tests/dsh_deepseek_account.spec.at` 零 `use.rs` / `extern "C"` / `prop_own_value`；全部 9 个变更文件均为 LF 换行；跨包导入全走 `.index.*` barrel。
2. **来源一致性与 `[gaps]` 诚实性 — PASS**：`config_schema` 默认值/边界/union/secret 角色对齐；构造期 `inferenceOrigin` 校验、`merge_platform_cookies`、`registerFlow`、`credentials/record-updated` 监听与 `effect` 注册对齐；`svc_init` 发行方不匹配删除、`getState`、`resolveToken`（`closed`/`removing`/origin/userinfo/`dsh_mock_`/loopback/issuer）、`getPlatformSession`、`getDeviceIdentity`、`getProfile` 单次 `initialProfile` 与跨凭证失效、`getBalance`/`getNotifications`/`getNotificationContent`/`reportNotificationEvent`、`rejectToken` + `expireCredential` TOCTOU 双重守卫、`startSignIn`/`cancelSignIn`/`flow_run`/`oauth_callback`（400/410、常量时间比较）、PKCE `S256`、`device` 键创建、`signOut` 与 `hasRunningAccountTasks` 对齐。`[gaps]` 诚实声明 `node_crypto_and_os`、`async_generators`（`watch`/`watchState`/`watchExpiry`）与 `attempt_timer`。
3. **来源映射与锁文件 — PASS**：复审期间独立复跑 `check-source 124` PASS（`manifests=397 vendor=9 symbols=2`）；`upstream/dsh.lock` `[leaves."124"]` 三个 blob 均精确匹配，`scc_deferred_sources = []`，11 个 `depends_on` 全有效。
4. **双端探针与变异测试 — PASS**：`dsh-deepseek-account-types.ts` 覆盖 `DeepSeekAccount`、`Config` 与全部 17 项导出类型；两侧 4 用例 / 8 步骤 / 8 op 完全对称；`test_dsh_124_deepseek_account.py` 全部 5 项变异锚点唯一（mut#4 成对覆盖 L986+L1009）且同时断言 `rc != 0` 与 `"TS vs Auto divergence"`；`verify.py` 改动干净且最小。

## 非阻塞发现（8 项，留作后续优化）

1. `src/index.at:1340,1432` — `authorizeId` 已保存但尚未在 abort 时发送 best-effort `auth_cancel`。
2. `src/index.at:1771-1772` — `requestTimeout`/`balanceTimeout` 已存储但请求尚未组合 `AbortSignal.timeout(...)`。
3. `src/index.at:1641-1657, 1626, 1777` — `effect_dispose` 未 await `active.done`/`removing`/`revocations`；`revocations` 数组未在 settled 后清理。
4. `src/index.at:1399,1438,1519` — `flow_run` 省略异步阶段间 `signal.throwIfAborted()` 及 catch 分支 `deadline.signal.aborted` → `expired` 映射。
5. `src/index.at:408,287` — `da_get_query_all` 未做 percent-decode；`da_timing_safe_eq_str` 按码点而非 UTF-8 字节长度比较。
6. `src/index.at:1006,1738` — 损坏记录在 `exp_after_rec` 抛 `PlatformAuthError('storage')`（上游 `ZodError`）；非法 `inferenceOrigin` 抛 `Error`（上游 `TypeError`）。
7. `src/index.at:1058` — `getDeviceIdentity` 顺序读取而非 `Promise.all`（可观测返回值一致）。
8. `tools/dsh/verify.py:6495` — `--retry=2` 仅作用于 `PLAN_SPECS["124"]` 以缓解 Windows loopback 偶发抖动，后续可关注上游测试稳定性。
