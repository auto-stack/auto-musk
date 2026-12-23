# PLAN-098 交付报告 · `@deepseek-ai/dsh-token-meter` 核心计算（第 1/2 片）

- **状态**: 已完成并通过独立只读复审（R1 `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 6`）
- **功能提交**: `a5f7b13`（`plan-098-dev`）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: `packages/llm/token-meter/src/{estimate,types,projection,turn-usage,client,surface-fold,route-pricing}.ts` (7/12；剩余 5 文件 `surface-projection`/`measurement-projection`/`breakdown-projection`/`usage-projection`/`index` 推迟至 `PLAN-099`)
- **实现方式**: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；`[package_imports]` 校验 `dsh_llm.index`）

## 验证结果

| 项目 | 结果 |
|---|---|
| `check-source 098` | `PASS`（`manifests=397`, `vendor=9`, `symbols=20`, `scc_deferred_sources` 5 项） |
| `compare 098` | `PASS`（Vitest `47/47`, `pending=0`, `type_probe=0`, `auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=ecd4698866ab8ef8`） |
| `test_dsh_098_token_meter_core.py` + `011` | `7/7 OK`（`Ran 7 tests in 1899.680s`，2 负例 + 5/5 非等价语义变异被杀） |
| 独立复审 R1 | `VERDICT: PASS`, `blocking_findings: 0`, `non_blocking_findings: 6` |

## 关键记录

- `a2r` 编译适配：`turn_usage.at` 将 `i64` 模块常量改为 `tu_max_safe_i64()`/`tu_max_i32_i64()` 函数、将 `else if` 改为嵌套 `else { if ... }`、将 `TurnTokenUsage` 简化为 `{ pub js_val JsVal }` 包装结构；`surface_fold.at` 对齐 `derive_event_message(event, JsVal.of_undefined())` 双参数签名。
- 双端夹具对齐：`token-meter-core-types.ts` 对齐 `SystemMessage.source.kind = 'system-prompt'`；`token-meter-core.ts` 与 `token_meter_core.spec.at` 均使用真实 `AssistantStream` 分片封装 `{ type: 'chunk', time: 2, chunk: { type: 'usage', usage } }`。
- 6 项非阻塞备注已记录于复审报告，其中 `projection.at` 数值类型与 `turn_usage.at` 非字符串 `type` 边界可在 `PLAN-099` 或后续按需收紧。
