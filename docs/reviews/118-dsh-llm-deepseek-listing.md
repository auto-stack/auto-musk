# PLAN-118 独立复审 · `@deepseek-ai/dsh-llm-deepseek` 模型列表与目录解析（第 4 片，4/29）

## R1 复审（PASS）

- **被审提交**: `9f89e73bad9d3848f5e835252faee293ccb6cfaf`（base `ae2db90`）
- **复审子代理**: `b526d4d6-fba4-476f-8367-0b612fb650a1`
- **结论**: `VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 5`）
- **核查要点**:
  1. 全部 4 份源码 blob、`package.json` blob 与 3 份测试 blob（`listing`、`listing-cache`、`listed-catalog`）与固定上游 `9c2670d3bce5275e0d1610272958121af87787bb` 完全一致；`scc_deferred_sources` 精确列出最后 3 个文件（`adapter.ts`, `host.ts`, `index.ts`），累计 `26/29`。
  2. `config.at:50` 修复（`TAG_FLOAT: 8 -> 13`）经 `vendor/cosmokit/src/misc.at:17`（`JS_FLOAT = 13`）证实正确，其余 `llm-deepseek` 文件均已使用 `13`。
  3. 15 个变更文件全部为 LF-only、零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、跨包仅经 `.index` 桶导入、零已跟踪 `.pyc`。
  4. 收据核验：`source-check.json`（`peer_checks=3`）、`compare-receipt.json`（`vitest=135/135`, `pending=0`, `traces=8`, `first_diff=null`, `binary_sha256=ee896a1dce42eb3b`），双端 JSONL 逐字节一致（`2378` bytes）；`verify.py` 仅新增 `PLAN_SPECS["118"]`。
  5. 5/5 变异锚点（`listing_config_timeout_check`、`listing_url_strip_443`、`listing_badge_require_en`、`listing_cache_warn_once`、`listed_catalog_cap_max_tokens`）唯一、非等价且被真实用例覆盖。
- **非阻塞问题**:
  1. `listing_config.at:71` & `listing-config.toml`: schema 使用 `.min_f64(0.0d)`（运行时 `resolve_listing_timing` 仍严格拒绝 `0.0`），可补充 `[gaps]` 说明。
  2. `listing_config.at:50-58`: `lc_is_safe_int` 未包含 `TAG_NEG_ZERO` (11)。
  3. `listing_cache.at:108-115`: `lca_current` 在 `listing` 为 `undefined` 时省略键而非显式设为 `undefined`。
  4. `listed_catalog.at:119,104-114,294-296`: 两处字面量 `13` 未提取常量；`cat_parse_semver` 接受大写 `'V'` 且未防超长数字串 `i64` 溢出。
  5. `listing.at:271` & `llm-deepseek-listing.ts:62`: 探针仅测单字非 ASCII badge，未直接测多字 CJK/emoji/组合音标。
