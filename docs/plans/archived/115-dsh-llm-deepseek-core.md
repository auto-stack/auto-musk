# PLAN-115: `@deepseek-ai/dsh-llm-deepseek` 核心基础模块（第 1/4 片，9/29）

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-llm-deepseek` (`packages/llm/llm-deepseek`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/types.ts`, `src/wire-types.ts`, `src/defaults.ts`, `src/models.ts`, `src/image-tokens.ts`, `src/request-pricing.ts`, `src/model-info.ts`, `src/credential.ts`, `src/config.ts`（9/29；其余 20 文件列于 `scc_deferred_sources` 推迟至 `PLAN-116`～`118`）
- 测试文件: `tests/built-in-catalog.spec.ts`, `tests/credential.spec.ts`, `tests/model-info.spec.ts`, `tests/image-tokens.spec.ts`, `tests/request-pricing.spec.ts`
- 目标包: `packages/llm/llm-deepseek` (`dsh_llm_deepseek`)
- 运行时依赖: `cosmokit`, `schemastery`, `cordis`, `dsh_brand`, `util_values`, `dsh_timeout`, `dsh_llm`, `dsh_attachment`, `dsh_launch_environment`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包仅经 `.index` 桶导入；LF-only；`baseURL` 校验接缝见 `config.toml` `[gaps]`）

## 目标与验收

1. 逐字镜像 9 个核心基础模块：`types.at`、`wire_types.at`、`defaults.at`、`models.at`、`image_tokens.at`（`v41` 视觉 token 计算器 + `f64` 像素运算 + Newton-Raphson `it_sqrt_f64`）、`request_pricing.at`、`model_info.at`、`credential.at`、`config.at`（全部 33 条校验错误消息与 Schemastery `Config`）。
2. `check-source 115` 与 `compare 115` 全绿（Vitest `54/54`, `pending=0`, `total=54`；`auto_cases=4 == ts_cases`, `traces=8`, `first_diff=null`, `a2r`, `legacy_dispatches=0`）。
3. `tests/test_dsh_115_llm_deepseek_core.py` + `tests/test_dsh_011_verify_contract.py` `7/7 OK`（2 负例 + 5/5 非等价唯一锚点变异被杀）。
4. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`（`non_blocking_findings: 5`）。
