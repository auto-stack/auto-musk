# PLAN-120 独立复审记录

- **复审对象**：`plan-120-dev` @ `ee4b797805cfd117669c89b88c4f8024c33dedb8`（基线 `1e50f6c`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`
- **复审代理**：独立只读 `self` 子代理（`52285d53-3823-4fd8-bb76-27f5c49d0917`）
- **结论**：**`VERDICT: PASS`**（`blocking_findings: 0`，`non_blocking_findings: 5`）

## 分项结论

1. **Git 卫生与纯度 — PASS**：11 个变更文件、零 `.rs`、零 `.pyc` 提交、零 CRLF、零禁用 token，跨包导入全部走 `.index.*` barrel。
2. **上游一致性 — PASS**：`config.at` 与 `index.at` 完整对齐上游（`Config` schema、`plainOptions`、`resolveAdapterOptions`、eager 校验、`MISSING_CREDENTIAL` 错误消息、`presentApiKey` 仅吞掉 `MISSING_CREDENTIAL`、`createModelListingCache`、`registerConfigurableProviders`、`registerDeepSeekProvider` 钩子、`connect` abort 重抛与非 abort 回退、`admit` 拒绝、`discoverModels` 凭证门控、`loader/volatile-update` 切换失效与非法配置忽略）。
3. **来源映射与锁文件 — PASS**：全部 4 个上游 blob 哈希精确匹配，`scc_deferred_sources = []`，`depends_on` 含 `034`（`launch-environment`），`[gaps]` 准确记录。
4. **双端探针与变异测试 — PASS**：挂载真实 Cordis `Context` (`reflect` + `sym_isolate()`) 与真实 `Volatile` `models` 切换；负向篡改与 5/5 语义变异均击杀。
5. **`verify.py` 改动范围 — PASS**：严格限定 `+69` 行仅新增 `PLAN_SPECS["120"]`。

## 非阻塞发现（5 项，留作后续优化）

1. `src/index.at:205` — 使用 `listing.raw == prev.raw` 判等，后续可改用 `listing.same_ref(prev)`。
2. `src/index.at:251-265` — `ak_settings_ns` 在 `options.id == ""` 时回退到 `name`，上游 `??` 仅对 `null`/`undefined` 回退。
3. `src/index.at:75-89` / `probes/llm-deepseek-api-key.ts:141-214` — `api_key_take_warn_logs` 未在探针中直接触发问题告警去重断言。
4. `src/config.at:127-128` — 委托 `model_listing_url` 比较 origin 未剥离 URL userinfo（已在 `config.toml` 记录 `origin_comparison`）。
5. `probes/llm-deepseek-api-key.ts:10` / `tests/llm_deepseek_api_key.spec.at:163-195` — 残留注释与未使用 dispatch 分支（`vol_get`、`vol_set`、`refl_get`、`env_get`）。
