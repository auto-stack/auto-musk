# PLAN-045 · `@deepseek-ai/dsh-session-format`（R4-A 收官片，8 源文件）

> 对应架构：[设计 014](../designs/014-native-harness.md#r4--核心能力协议底座session-v4llm-与-agent-loop) · [移植路线](../roadmaps/native-harness.md#r4-a--核心底座与协议叶子)
> 前置依赖：`PLAN-010`（`cosmokit`）、`PLAN-027`（`cordis`）、`PLAN-036`（`util/values`）
> 冻结上游基线：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）

## 目标与范围

以零 `.rs`、零 `use.rs`、零 `extern "C"` 纯 Auto 在 `D:/autostack/.wt/musk-045/auto-musk` 交付 R4-A 收官包 `@deepseek-ai/dsh-session-format` 全部 8 份源文件（`types.ts`、`error.ts`、`json.ts`、`filename.ts`、`context.ts`、`chain.ts`、`catalog.ts`、`index.ts`），闭环流式相邻版本格式迁移框架并交接 R4-B。

## 冻结上游规格（Vitest）

- `packages/session/session-format/tests/catalog.spec.ts`（11 含 `it.each` 2 项）
- `packages/session/session-format/tests/chain.spec.ts`（8）
- `packages/session/session-format/tests/filename.spec.ts`（2）
- `packages/session/session-format/tests/json.spec.ts`（10 含 `it.each` 7 项）
- 合计：**`31/31`** 通过、`0` 跳过。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 045 --repo D:/github/deepseek-harness` 通过（pinned commit、8 个 TOML 映射、`[package_imports]` 桶导入检查与纯 Auto 检查）。
2. `python -B tools/dsh/verify.py compare 045 --repo D:/github/deepseek-harness` 通过（`vitest=31/31`, `vitest_pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`）。
3. `python -B -m unittest tests/test_dsh_045_session_format.py -v` 全绿（含 4 项语义变异负控与锁/桶越权负控）。
4. 跨期回归（`compare 036`、`compare 044`、`tests/test_dsh_011_verify_contract.py`）与 `wt-guard.ps1` (`clean`) 通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。
