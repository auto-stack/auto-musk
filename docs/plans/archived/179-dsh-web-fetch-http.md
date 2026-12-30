# PLAN-179: `@deepseek-ai/dsh-web-fetch-http`

- **状态**: 已完成（已归档；独立复审 `VERDICT: PASS`，0 blocking）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **包覆盖范围**: `3/3` 完整包闭合
  - `packages/web/web-fetch-http/src/policy.ts`（blob `a106958f1ed308e8d4abe67e13338cc5a9724506`）→ `packages/web/web-fetch-http/src/policy.at`
  - `packages/web/web-fetch-http/src/provider.ts`（blob `a8b0217593b7d9e9f494f63ee4d47ca64cd72c1b`）→ `packages/web/web-fetch-http/src/provider.at`
  - `packages/web/web-fetch-http/src/index.ts`（blob `eda6f90d3ef4060c5eb11e05db00f64249b25593`）→ `packages/web/web-fetch-http/src/index.at`
- **前置叶节点**: `022`（`schemastery`）、`027`（`cordis`）、`043`（`dsh-timeout`）、`129`（`dsh-web`）
- **上游测试**: `packages/web/web-fetch-http/tests/fetch-http.spec.ts`（blob `c66876cc5b3fb47e1a69a010ebd96dcdf2a5b127`）+ `packages/web/web-fetch-http/tests/proxy.spec.ts`（blob `88c11883ff0a63d694ee5b4363c09a4dab4ca9d0`）

## 目标与契约

1. `policy.at`: 纯 Auto 实现 `WEB_FETCH_MAX_URL_LENGTH = 2048`、`FetchableKind`、`parse_fetch_url`（HTTP(S) 协议限定、禁止内嵌凭证、默认端口省略、大小写规范化、`.`/`..` 与末尾斜杠规范化）、`validate_fetch_url`、`resolve_url`、`is_same_origin`、`classify_content_type`、`parse_charset`、`decoder_for_charset`（UTF-8 默认与严格恢复、Windows-1252/ISO-8859-1、UTF-16LE/BE、GBK 常见测试字表）。
2. `provider.at`: 实现 `LOCAL_FETCH_PROVIDER_ID = "http"`、`HttpFetchLimits`、8 语种 `description`、`HttpFetchProvider`（`available()`、预中止/超时 `deadline` 释放、`301/302/303/307/308` 同源重定向循环与预算/缺失 `Location`/目标重校验、`Content-Length` 预检、流式 `readCapped` 恰好满额不截断、字符截断、响应体 cancel）。Node `undici.fetch` 通过 `set_web_fetch_transport` / `reset_web_fetch_transport` 接缝抽象。
3. `index.at`: 导出 `DEFAULT_USER_AGENT`、`name = "web-fetch-http"`、`inject()` → `["web"]`、`config_schema()`（返回 `Schema`，默认值 `5_000_000`/`100_000`/`30_000`/`5`/`DEFAULT_USER_AGENT`）、严格配置校验与 `apply(ctx, config)` 注册到 `ctx.web`。

## 验收结果

- [x] `python -B tools/dsh/verify.py check-source 179 --repo D:/github/deepseek-harness` PASS（`symbols=16`）
- [x] `python -B tools/dsh/verify.py compare 179 --repo D:/github/deepseek-harness` PASS（`vitest=80/80`、`auto_cases=3`、`traces=6`、`bin_sha256=6b30d64a69ecaaf1`）
- [x] `python -B -m unittest tests.test_dsh_179_web_fetch_http -v` `4/4 OK`（`1072.173s`，5/5 变异被 `TS vs Auto divergence` 击杀）
- [x] 独立只读复审 `VERDICT: PASS`（0 blocking，第 2 轮 `c5f339a`；复验 `test_01`/`02`/`04` `3/3 OK`，`453.251s`）
- **关联文档**: [交付报告](../reports/179-dsh-web-fetch-http.md) · [复审报告](../reviews/179-dsh-web-fetch-http.md)
