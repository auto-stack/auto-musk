# PLAN-129 独立复审记录

- **复审对象**：`plan-129-dev` @ `b6a10b2`（R1）→ `01c1ab2`（R2，基线 `111c1f7`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`
- **复审代理**：独立只读 `self` 子代理（`3fd6b178-5069-47b4-979d-8d93cc0c6a49`）
- **结论**：**`VERDICT: PASS`**（R1 发现 1 项阻塞已于 `01c1ab2` 修复；R2：`blocking_findings: 0`，`non_blocking_findings: 3`）

## 分项结论

1. **Pure Auto 合规 — PASS**：零 `.rs`、零 `.pyc`、零 `use.rs`/`extern "C"`/`prop_own_value`，全部变更文件 LF 换行，跨包导入全走 `.index.*` barrel，无 symlink/junction。
2. **来源一致性与 `[gaps]` 诚实性 — PASS（R2）**：`types.at` 精确镜像 `WebError`（继承 `HarnessError.prototype`、`code` 可枚举、`cause` 转发）；`index.at` 精确镜像 `WebRuntime`（`TypertRemoteService`、R2 补齐 `self_obj.typertRemote` 冻结绑定、`Config` volatile、`registerSearchProvider`/`registerFetchProvider` 独立命名空间与调用方 `ctx.effect`、`listProviders` 注册序与缺省省略、`emitProvidersChanged` 同步/异步异常隔离、`search`/`searchReady`/`fetch`/`fetchReady` 选择规则、DeepSeek 路由偏好、`maxResults` 截断、中止信号透传、`set_web_env`/`reset_web_env` 接缝）。
3. **来源映射与锁文件 — PASS**：R2 独立复跑 `check-source 129` PASS（`manifests=397 vendor=9 symbols=3`）；4 个上游 blob 精确匹配，`scc_deferred_sources = []`。
4. **双端探针与变异测试 — PASS**：4 用例 / 8 轨迹对齐上游 `web.spec.ts`（45 条 Vitest），R2 核验 `typertRemote`（`serviceKey: "web"`, `namespace: "web"`, `frozen: true`）双端一致；5 项变异锚点唯一且未变动。

## R1 阻塞修复

- `packages/web/web/src/index.at`（`01c1ab2`）：引入 `cordis.index.proxy_set` 并将 `bind_typert_remote(...)` 返回的冻结 `{ service, serviceKey, namespace }` 对象赋给 `self_obj.typertRemote`，同时在 `tools/dsh/probes/dsh-web.ts` 与 `packages/web/web/tests/dsh_web.spec.at` 的 `case_4` 断言 `typert_service_key`、`typert_namespace`、`typert_frozen`。

## 非阻塞发现（3 项）

1. `packages/web/web/src/index.at:368-371` — `web_cap_sources` 在负数 `maxResults` 下返回 `[]`，与 JS `Array.prototype.slice(0, maxResults)` 不同（实际业务中 `maxResults` 为非负上限）。
2. 双端探针覆盖仍未单列 `WebError` `cause` / Auto 侧 `instanceof Error`、`fetchReady` 省略 `ready()`、`liveConfig` 热更新以及 `case_1` 精确告警载荷。
3. `packages/web/web/src/types.at:57-62` — `WebErrCtorCb.invoke` 使用 `.as_str()` 而非 `safe_js_to_string` 强制转换非字符串参数。
