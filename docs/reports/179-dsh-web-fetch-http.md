# 交付报告 — PLAN-179 (`@deepseek-ai/dsh-web-fetch-http`)

- **状态**: 已完成（已通过独立只读复审 `VERDICT: PASS`，0 blocking）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **包覆盖范围**: `3/3` 完整包闭合（纯 Auto，零 `.rs`）
  - `packages/web/web-fetch-http/src/policy.ts`（`a106958f1ed308e8d4abe67e13338cc5a9724506`）→ `packages/web/web-fetch-http/src/policy.at`
  - `packages/web/web-fetch-http/src/provider.ts`（`a8b0217593b7d9e9f494f63ee4d47ca64cd72c1b`）→ `packages/web/web-fetch-http/src/provider.at`
  - `packages/web/web-fetch-http/src/index.ts`（`eda6f90d3ef4060c5eb11e05db00f64249b25593`）→ `packages/web/web-fetch-http/src/index.at`
- **前置叶节点**: `022`（`schemastery`）、`027`（`cordis`）、`043`（`dsh-timeout`）、`129`（`dsh-web`）
- **分支提交**: `1694d59`（实现）+ `c5f339a`（复审修复）

## 交付内容

1. **策略层 (`policy.at`)**:
   - `WEB_FETCH_MAX_URL_LENGTH = 2048`、`FetchableKind`、`parse_fetch_url`、`validate_fetch_url`、`resolve_url`、`is_same_origin`、`classify_content_type`、`parse_charset`、`decoder_for_charset`。
   - 完整实现严格/非严格 UTF-8 解码（含 `stream` 截断语义、过长/代理/越界拒绝）、Windows-1252/ISO-8859-1、UTF-16LE/BE 与常用 GBK 查表；所有精简边界已如实披露于 `policy.toml` `[gaps]`。
   - 修复 `pol_remove_dot_segments` 末尾斜杠丢失缺陷，覆盖 `/dir/`、`/a/./`、`/a/b/../` 与目录相对重定向。
2. **提供者层 (`provider.at`)**:
   - `LOCAL_FETCH_PROVIDER_ID = "http"`、`HttpFetchLimits`、逐字对齐 8 语种 `description`、`HttpFetchProvider`（`available()`、预中止、`deadline` 双向释放、`301/302/303/307/308` 同源重定向循环与预算/缺失 `Location`/目标重校验/body cancel、`Content-Length` 预检、流式 `readCapped` 恰好满额不截断、UTF-16 字符截断、`translateAbortOrNetwork`）。
   - Node `undici.fetch`（及代理 dispatcher）通过 `set_web_fetch_transport` / `reset_web_fetch_transport` 接缝抽象（披露于 `provider.toml` `[gaps]`）。
3. **插件入口 (`index.at`)**:
   - 导出 `DEFAULT_USER_AGENT`、`name = "web-fetch-http"`、`inject()` → `["web"]`、`config_schema()`（返回 `Schema`，默认值 `5_000_000`/`100_000`/`30_000`/`5`/`DEFAULT_USER_AGENT`）、严格配置校验与 `apply(ctx, config)` 注册到 `ctx.web`。

## 验证结果

- `check-source 179`: `PASS`（`symbols=16`, `manifests=397`, `vendor=9`）
- `compare 179`: `PASS`（`vitest=80/80`、`auto_cases=3`、`traces=6`、`bin_sha256=6b30d64a69ecaaf1`；`PLAN_SPECS["179"]` 启用 `--no-file-parallelism --maxWorkers=1` 避免 `fetch-http.spec.ts` 与 `proxy.spec.ts` 并行竞态）
- `tests.test_dsh_179_web_fetch_http`: `4/4 OK`（`1072.173s`，5/5 变异被 `"TS vs Auto divergence"` 击杀）
- 复审修复后复验 `test_01`/`02`/`04`: `3/3 OK`（`453.251s`）
- 独立复审: `VERDICT: PASS`（0 blocking，[复审报告](../reviews/179-dsh-web-fetch-http.md)）
