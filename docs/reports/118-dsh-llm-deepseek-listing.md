# PLAN-118 交付报告 · `@deepseek-ai/dsh-llm-deepseek` 模型列表与目录解析（第 4 片，4/29）

- **状态**: 已完成并通过独立只读复审（`VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 5`）
- **提交**: `9f89e73`（功能与验证套件，15 个文件，+3103/-1，含 `config.at:50` `TAG_FLOAT` 修正）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: `packages/llm/llm-deepseek/src/{listing-config,listing,listing-cache,listed-catalog}.ts`（4/29；累计 26/29，剩余 `adapter.ts`, `host.ts`, `index.ts` 推迟至 `PLAN-119`）
- **实现方式**: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包仅经 `.index` 桶导入；LF-only；简化接缝见 `listing.toml`、`listing-cache.toml`、`listed-catalog.toml` `[gaps]`）

## 验证结果

| 项目 | 结果 |
|---|---|
| `check-source 118` | `PASS`（`manifests=397`, `vendor=9`, `symbols=12`, `peer_checks=3`, `scc_deferred_sources=3`, `out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-118-9cojrrks`） |
| `compare 118` | `PASS`（首轮即过；Vitest `135/135`, `pending=0`, `total=135`, `auto_cases=4`, `traces=8`, `first_diff=null`, `bin_sha256=ee896a1dce42eb3b`, `out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-118-i6eyne7y`） |
| `PLAN-117` / `PLAN-115` 零回归 | `check-source PASS plan=117` + `compare PASS plan=117 vitest=133/133 bin_sha256=ebc51794da98e11d` + `compare PASS plan=115 vitest=54/54 bin_sha256=ba389a5af616df29` |
| `test_dsh_118_llm_deepseek_listing.py` + `011` | `7/7 OK`（`Ran 7 tests in 1037.622s -> OK`，2 负例 + 5/5 非等价唯一锚点变异全杀 + 4 契约） |
| 独立复审 R1 | `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 5`（子代理 `b526d4d6-fba4-476f-8367-0b612fb650a1`） |

## 关键实现发现

- `case_4` 联调捕获并修复 `PLAN-115` 遗留的 `config.at:50` `TAG_FLOAT` 误写（`8` `JS_SYMBOL` → `13` `JS_FLOAT`），同步重跑 `compare 115` 确认零回归。
- `case_3` 移除第二次失败前的 `invalidate()` 后，真实覆盖 `warn-once` 连续失败抑制分支（`loads_total=4`, `warns=1`, `changes_total=2`），`listing_cache_warn_once` 变异首轮被杀。
