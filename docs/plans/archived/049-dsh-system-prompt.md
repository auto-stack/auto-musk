# PLAN-049 · `@deepseek-ai/dsh-system-prompt` 系统提示词装配、作用域覆盖与工具排序（R4-B，1 源文件）

> 对应架构：[设计 014](../designs/014-native-harness.md#r4--核心能力协议底座session-v4llm-与-agent-loop) · [移植路线](../roadmaps/native-harness.md#r4-b--llm-与会话底座)
> 前置依赖：`PLAN-010`（`cosmokit`）、`PLAN-022`（`schemastery`）、`PLAN-027`（`cordis`）、`PLAN-043`（`dsh-scope`）、`PLAN-048`（`dsh-llm`）
> 冻结上游基线：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）

## 目标与范围

以零 `.rs`、零 `use.rs`、零 `extern "C"` 纯 Auto 在 `D:/autostack/.wt/musk-049/auto-musk` 交付 `@deepseek-ai/dsh-system-prompt` 全包 `1/1` 源文件（699 行）：

1. `packages/core/system-prompt/src/index.ts`（blob `66d0e53a39a8f8bf8329c89629db571a8e65cd83`，`scc_deferred_sources = []`）

## 冻结上游规格（Vitest）

- `packages/core/system-prompt/tests/system-prompt.spec.ts`（blob `ab27791466f12693957a3c76a8e217276aafaa41`）
- `packages/core/system-prompt/tests/scoped.spec.ts`（blob `b9ffa1a09207fde225fb8e3b1e7d8e299a4c4e05`）
- `packages/core/system-prompt/tests/tool-order.spec.ts`（blob `9218dab72ae79b67ba43f0ae6e7c50f473453182`）
- 合计：**`87/87`** 通过、`0` 跳过。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 049 --repo D:/github/deepseek-harness` 通过，且 `scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 049 --repo D:/github/deepseek-harness` 通过（`vitest_pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`）。
3. `python -B -m unittest tests/test_dsh_049_system_prompt.py -v` 全绿（含 2 项源锁/桶越权负控 + 4 项语义变异负控）。
4. 跨期回归（`compare 043`、`compare 048`、`compare 027`、`tests/test_dsh_011_verify_contract.py`）与 `wt-guard.ps1` (`clean`) 通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与已知边界说明

- `PLAN_SPECS["049"].ts_typeprobe_exact_optional = False`：`tools/dsh/probes/system-prompt-types.ts` 传递引入 `vendor/cordis/src/{events,logger,reflect,registry}.ts` 与 `vendor/schemastery/src/index.ts`，其在 `exactOptionalPropertyTypes: true` 下产生 `TS2322` / `TS2375` / `TS2379` / `TS2412`，故与 `043`/`044`/`046`–`048` 一致保持关闭（`PLAN_SPECS["045"]` 仍保持 `True`）。
- 仅在运行时依赖 `cosmokit`、`schemastery`、`cordis`、`dsh_scope`；`@deepseek-ai/dsh-llm` 仅用于类型检查（`system-prompt-types.ts` / 上游 Vitest）。
