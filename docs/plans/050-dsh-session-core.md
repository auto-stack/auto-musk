# PLAN-050 · `@deepseek-ai/dsh-session` 底座类型、序列范围、请求头折叠、工具历史、尾修复与分叉种子（R4-B，第 1/3 片）

> 对应架构：[设计 014](../designs/014-native-harness.md#r4--核心能力协议底座session-v4llm-与-agent-loop) · [移植路线](../roadmaps/native-harness.md#r4-b--llm-与会话底座)
> 前置依赖：`PLAN-010`（`cosmokit`）、`PLAN-022`（`schemastery`）、`PLAN-027`（`cordis`）、`PLAN-034`（`dsh-brand`）、`PLAN-036`（`dsh-util-values`）、`PLAN-048`（`dsh-llm`）
> 冻结上游基线：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）

## 目标与范围

以零 `.rs`、零 `use.rs`、零 `extern "C"` 纯 Auto 在 `D:/autostack/.wt/musk-050/auto-musk` 交付 `@deepseek-ai/dsh-session` 的 7 个无环基础源文件（第 1/3 片，共 1,123 行）：

1. `packages/core/session/src/known-event-types.ts`（91L，blob `466e76bb80845580ae24b2e72cc1bafbea88fc2b`）
2. `packages/core/session/src/types.ts`（574L，blob `0cf13c86a0313ba8869f36bb48004e61dc4cb685`）
3. `packages/core/session/src/seq-ranges.ts`（73L，blob `fc77fc397e2e32d170cc15fd7f9bdb80484c71ea`）
4. `packages/core/session/src/request-header.ts`（69L，blob `326165a1bdbdf5aaae53ed94ea5436ab4064f7c2`）
5. `packages/core/session/src/tool-history.ts`（75L，blob `90c28dab06aedda41dbe60cc93481551ca3dc392`）
6. `packages/core/session/src/repair.ts`（211L，blob `bb32f01ca06af2c496fa4c68fed287297e1b7fce`）
7. `packages/core/session/src/fork.ts`（30L，blob `8d5b2219768ce0a660b461166d50dcb80f3bcff2`）

延后到后续切片（`scc_deferred_sources`）：
- `packages/core/session/src/surface.ts`（758L，`PLAN-051`）
- `packages/core/session/src/preparation.ts`（49L，`PLAN-052`）
- `packages/core/session/src/index.ts`（1,555L，`PLAN-052`）

## 冻结上游规格（Vitest）

- `packages/core/session/tests/seq-ranges.spec.ts`（blob `89a05dc50a337940f94e2f29a479cd12c74551b4`）
- `packages/core/session/tests/repair.spec.ts`（blob `f70b1ac83f476b403ee89e33cc8c1414c721d926`）
- 合计：**`41/41`** 通过、`0` 跳过。
- 说明：`sequence-types.spec.ts`、`request-header.spec.ts`、`tool-history.spec.ts`、`fork.spec.ts` 均构造 `Session` / `SessionStore`，归属 `PLAN-052` 运行；本片通过双端探针 `tools/dsh/probes/session-core.ts` 覆盖全部 7 个模块的核心语义与边界。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 050 --repo D:/github/deepseek-harness` 通过，`scc_deferred_sources` 精确列出 3 个延后文件。
2. `python -B tools/dsh/verify.py compare 050 --repo D:/github/deepseek-harness` 通过（`vitest_pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`）。
3. `python -B -m unittest tests/test_dsh_050_session_core.py -v` 全绿（含 2 项源锁/桶越权负控 + 4 项语义变异负控）。
4. 跨期回归（`compare 048`、`compare 049`、`compare 027`、`tests/test_dsh_011_verify_contract.py`）与 `wt-guard.ps1` (`clean`) 通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与已知边界说明

- `SessionSeq` 与 `SessionLogOffset` 内部以 `i64` / `f64` 处理 `0..=9007199254740991`（`Number.MAX_SAFE_INTEGER`），避免 32 位 `int` 溢出。
- `PLAN_SPECS["050"].ts_typeprobe_exact_optional = False`：`tools/dsh/probes/session-core-types.ts` 传递引入 `vendor/cordis` 与 `vendor/schemastery` 类型（与 `043`/`044`/`046`–`049` 一致）。
- 全部跨包运行时依赖经桶入口 `<pkg>.index.*` 导入，并在对应 `upstream/maps/packages/core/session/src/*.toml` 中声明 `[package_imports]`。
