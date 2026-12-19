# PLAN-046 · `@deepseek-ai/dsh-llm` 底座叶子与校验策略（R4-B 第 1/3 片，8 源文件）

> 对应架构：[设计 014](../designs/014-native-harness.md#r4--核心能力协议底座session-v4llm-与-agent-loop) · [移植路线](../roadmaps/native-harness.md#r4-b--llm-与会话底座)
> 前置依赖：`PLAN-002`（`dsh-error`）、`PLAN-010`（`cosmokit`）、`PLAN-022`（`schemastery`）、`PLAN-027`（`cordis`）、`PLAN-034`（`dsh-brand`）、`PLAN-036`（`util/values`）、`PLAN-043`（`dsh-timeout`）
> 冻结上游基线：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）

## 目标与范围

以零 `.rs`、零 `use.rs`、零 `extern "C"` 纯 Auto 在 `D:/autostack/.wt/musk-046/auto-musk` 交付 `@deepseek-ai/dsh-llm` 第一片无环叶子与校验策略（8/13 源文件）：

1. `packages/llm/llm/src/types.ts` (`8a48b89895db0ddb8908ec6359eb67af60fe0f54`)
2. `packages/llm/llm/src/brand.ts` (`c919603da4fd02391b670517ba0669cd2e9094ec`)
3. `packages/llm/llm/src/api-key.ts` (`85d0b1ed604c62b5836a086514da5a0db060e528`)
4. `packages/llm/llm/src/attribution.ts` (`370d337182be3d2a4badf6f10dc217a9e8ee327f`)
5. `packages/llm/llm/src/call-config.ts` (`29b97bb46805dae14abfd8045f733b90ba9afad9`)
6. `packages/llm/llm/src/error.ts` (`4714f4ee07b06e02eb8c2677b2eaecf1e4e80b89`)
7. `packages/llm/llm/src/adapter-failure.ts` (`1a8a8cd30d746bc10bc1ed0dd40c879cb3e55b21`)
8. `packages/llm/llm/src/retry-policy.ts` (`fc7beb84ba598b928ad48d5377094e8e88dfb0f6`, primary lock source)

其余 5 份源文件递延至 `PLAN-047`（`content.ts`、`message.ts`、`assembler.ts`、`assistant-stream.ts`）与 `PLAN-048`（`index.ts`）。同时为既有的 `packages/util/error/` 补充 `pac.at`（不修改 `packages/util/error/src/index.at`，确保 `compare 002` 独立编译不受影响）。

## 冻结上游规格（Vitest）

- `packages/llm/llm/tests/retry-policy.spec.ts`（25 项含 `it.each` 16 + 3 项）
- `packages/llm/llm/tests/adapter-failure.spec.ts`（5 项）
- `packages/llm/llm/tests/attribution.spec.ts`（14 项含 `it.each` 2 + 4 项）
- `packages/llm/llm/tests/call-config.spec.ts`（6 项）
- 合计：**`50/50`** 通过、`0` 跳过。（`api-key.spec.ts` 依赖 `index.ts` 的 `assertUsableApiKey`，将在 `PLAN-048` 纳入 Vitest；`normalizeApiKey` 已在 `PLAN-046` 探针与 Auto 单测中全覆。）

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 046 --repo D:/github/deepseek-harness` 通过（pinned commit、8 个 TOML 映射、`[package_imports]` 桶导入检查与纯 Auto 检查）。
2. `python -B tools/dsh/verify.py compare 046 --repo D:/github/deepseek-harness` 通过（`vitest=50/50`, `vitest_pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`）。
3. `python -B -m unittest tests/test_dsh_046_llm_foundation.py -v` 全绿（含 4 项语义变异负控与锁/桶越权负控）。
4. 跨期回归（`compare 002`、`compare 022`、`compare 034`、`compare 036`、`compare 043`、`compare 045`、`tests/test_dsh_011_verify_contract.py`）与 `wt-guard.ps1` (`clean`) 通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与已知边界说明

- `PLAN_SPECS["046"].ts_typeprobe_exact_optional = False`：`tools/dsh/probes/llm-foundation-types.ts` 传递引入 `vendor/cordis/src/{events,logger,reflect,registry}.ts` 与 `vendor/schemastery/src/index.ts`，其在 `exactOptionalPropertyTypes: true` 下产生 `TS2322` / `TS2375` / `TS2379` / `TS2412`，故与 `043`/`044` 一致保持关闭（`PLAN_SPECS["045"]` 仍保持 `True`）。
- 恶意隐式转换哨兵：`vendor/cosmokit` 暂未实现 `Symbol.toPrimitive` 强制转换，`error.at` 与 `adapter_failure.at` 使用自有属性 `"__hostile_to_primitive"` 建模；待 `cosmokit` 补齐 `Symbol.toPrimitive` / `toString` / `valueOf` 语义后替换。
- 归因后缀环境变量：`attribution.at` 提供 `[auto_only_helpers]` `set_user_agent_suffix_env` / `clear_user_agent_suffix_env` 以便双端轨迹确定性复现 `DSH_USER_AGENT_SUFFIX`，避免修改宿主进程环境（与 `launch-environment` 约定一致）。
- `vendor/cosmokit` 桶导出增量：为使 `llm_foundation.spec.at` 真实计量 `failure`/`code` accessor 未被调用，按 `PLAN-044` `define_data_descriptor` 先例从 `vendor/cosmokit/src/index.at` 增量重导 `misc.accessor_call_count` 并登记至 `[auto_only_helpers]`。
