# PLAN-115 独立复审 · `@deepseek-ai/dsh-llm-deepseek` 核心基础模块（第 1/4 片，9/29）

## R1 复审（PASS）

- **被审提交**: `5bc1ab8fde142a0816b57db74550af464ca7d0fd`（parent `8a427f9`）
- **复审子代理**: `70c05747-aeac-4aef-aff7-731f7b8eaa8e`
- **结论**: `VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 5`）
- **核查要点**:
  1. 全部 9 份源码 blob、`package.json` blob 与 5 份测试 blob 与固定上游 `9c2670d3bce5275e0d1610272958121af87787bb` 完全一致；`scc_deferred_sources` 精确列出其余 20 个 `llm-deepseek/src/*.ts` 文件。
  2. 全部 25 个改动文件均为 LF-only、零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、跨包仅经 `.index` 桶导入、零已跟踪 `.pyc`。
  3. 逐项对齐 9 个模块：`defaults.at` 11 项常量、`models.at` 官方目录、`wire_types.at` 4 类型、`image_tokens.at` `v41` 计算器（`it_sqrt_f64` 相对误差 `<1e-15`）、`request_pricing.at` 5 常量与定价、`model_info.at` 能力与推理档位、`credential.at` 权威服务回退与错误包含、`config.at` 全部 33 条报错消息与 `config.toml` `[gaps]`。
  4. 收据核验：`compare-receipt.json`（`vitest 54/54`, `pending=0`, `a2r_dispatches=1`, `legacy_dispatches=0`, 双端 JSONL 逐字节一致）、`source-check.json`（`peer_checks=8`, `checked_symbols=43`）与 5/5 唯一非等价变异锚点。
- **非阻塞问题**:
  1. `packages/llm/llm-deepseek/src/config.at:273,281`: `streamIdleTimeoutMs` / `filesApiTimeoutMs` schema 使用 `.min_f64(0.0d)`（包含 `0`），运行时校验 `resolve_adapter_options` 仍严格拒绝 `<= 0`。
  2. `packages/llm/llm-deepseek/src/types.at:1-25`: 未单列导出 `RequestDefaults` 类型。
  3. `packages/llm/llm-deepseek/src/config.at:552` 等: 可选字段使用 `tag() != TAG_UNDEFINED` 而非 `!is_nullable(...)`。
  4. `packages/llm/llm-deepseek/src/request_pricing.at:154`: `offloaded` 使用真值判断而非严格 `=== true`。
  5. `packages/llm/llm-deepseek/src/config.at:322`: `proxy_has` 与 `model.has_own` 叠加对普通对象冗余。
