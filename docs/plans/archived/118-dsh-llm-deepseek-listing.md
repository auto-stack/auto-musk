# PLAN-118: `@deepseek-ai/dsh-llm-deepseek` 模型列表与目录解析（第 4 片，4/29；累计 26/29）

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-llm-deepseek` (`packages/llm/llm-deepseek`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/listing-config.ts`, `src/listing.ts`, `src/listing-cache.ts`, `src/listed-catalog.ts`（4/29；累计 26/29，其余 3 文件 `adapter.ts`, `host.ts`, `index.ts` 列于 `scc_deferred_sources` 推迟至 `PLAN-119`）
- 附带修复: `packages/llm/llm-deepseek/src/config.at:50`（`const TAG_FLOAT int = 8` → `13`，对齐 `cosmokit.JS_FLOAT`）
- 测试文件: `tests/listing.spec.ts` (84), `tests/listing-cache.spec.ts` (23), `tests/listed-catalog.spec.ts` (28)
- 目标包: `packages/llm/llm-deepseek` (`dsh_llm_deepseek`)
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包仅经 `.index` 桶导入；LF-only；简化接缝见 `listing.toml`、`listing-cache.toml`、`listed-catalog.toml` `[gaps]`）

## 目标与验收

1. 逐字镜像 4 个 listing 子系统模块：`listing_config.at`、`listing.at`、`listing_cache.at`、`listed_catalog.at`。
2. `check-source 118` 与 `compare 118` 全绿（Vitest `135/135`, `pending=0`, `total=135`；`auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `a2r`, `legacy_dispatches=0`）。
3. `PLAN-117` 与 `PLAN-115` 零回归（`compare 117` `133/133`、`compare 115` `54/54`）。
4. `tests/test_dsh_118_llm_deepseek_listing.py` + `tests/test_dsh_011_verify_contract.py` `7/7 OK`（2 负例 + 5/5 非等价唯一锚点变异全杀）。
5. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`（`non_blocking_findings: 5`）。
