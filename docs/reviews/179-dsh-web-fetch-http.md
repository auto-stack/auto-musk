# 独立复审报告 — PLAN-179 (`@deepseek-ai/dsh-web-fetch-http`)

- **计划**: `PLAN-179`（`3/3` 完整包闭合）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **复审对象**: `D:/autostack/.wt/musk-179/auto-musk`（`plan-179-dev`，第 1 轮 `1694d59` → 第 2 轮 `c5f339a`）
- **独立复审代理**: `69469b3a-6bbf-4afb-979e-89e5cd3d8a53`（只读，未执行构建或编辑）
- **最终结论**: **`VERDICT: PASS`（0 blocking）**

## 第 1 轮复审（`1694d59` → `BLOCK`）

### 阻塞项（已修复）
1. `packages/web/web-fetch-http/src/policy.at:200` `pol_remove_dot_segments`: `while i <= input.len()` 多跑一轮覆盖 `trailing_slash = false`，导致 `/dir/`、`/a/./`、`/a/b/../` 丢失末尾 `/` 并破坏目录相对重定向解析。

### 非阻塞披露与清理项（已同步处理）
1. `upstream/maps/packages/web/web-fetch-http/src/policy.toml` `[gaps]` 补充 `charset_subset`、`bom_and_surrogates`、`gbk_table`、`url_idna`（含未支持编码抛出缺少 `cause`、仅裁剪 ASCII 空白）。
2. 移除 `provider.at` 死初始化 `truncated_by_chars` 与 `index.at` 未使用常量 `TAG_INT`。

## 第 2 轮复审（`c5f339a` → `PASS`）

- `policy.at:200` 改为 `while i < input.len()`，保留末尾 `/` 与相对目录重定向语义。
- 在 `tools/dsh/probes/dsh-web-fetch-http.ts` 与 `packages/web/web-fetch-http/tests/dsh_web_fetch_http.spec.at` 同步补充 `trailingSlashPath`、`dotSlashPath`、`dotDotSlashPath` 与 `/dir/` → `302 Location: sub` → `/dir/sub`（`dirRedirPath`、`dirRedirContent`）对齐断言。
- `[gaps]`、纯净度（零 `.rs`、零 CRLF、零禁用令牌）与并发号段隔离（`"179"` 严格位于 `"201"` 之前）均已核验通过。
- 验证证据：`check-source 179 PASS`（`symbols=16`）、`compare 179 PASS`（`vitest=80/80`、`auto_cases=3`、`traces=6`）、`tests.test_dsh_179_web_fetch_http` `4/4 OK`（`1072.173s`，5/5 变异被 `"TS vs Auto divergence"` 击杀）、修复后 `test_01`/`02`/`04` `3/3 OK`（`453.251s`）。
