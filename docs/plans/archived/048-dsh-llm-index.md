# PLAN-048 · `@deepseek-ai/dsh-llm` 服务注册、拓扑路由与入口桶（R4-B 第 3/3 片，1 源文件）

> 对应架构：[设计 014](../../designs/014-native-harness.md#r4--核心能力协议底座session-v4llm-与-agent-loop) · [移植路线](../../roadmaps/native-harness.md#r4-b--llm-与会话底座)
> 前置依赖：`PLAN-010`（`cosmokit`）、`PLAN-022`（`schemastery`）、`PLAN-027`（`cordis`）、`PLAN-034`（`dsh-brand`）、`PLAN-036`（`util/values`）、`PLAN-043`（`dsh-util-crypto` / `dsh-timeout`）、`PLAN-044`（`dsh-typert-protocol`）、`PLAN-046`（`dsh-llm` 底座叶子）、`PLAN-047`（`dsh-llm` 消息/内容/流式聚合）
> 冻结上游基线：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
> 状态：**已完成并归档**（[交付报告](../../reports/048-dsh-llm-index.md) · [独立复审](../../reviews/048-dsh-llm-index.md)）

## 目标与范围

以零 `.rs`、零 `use.rs`、零 `extern "C"` 纯 Auto 在 `D:/autostack/.wt/musk-048/auto-musk` 交付 `@deepseek-ai/dsh-llm` 最后一片（1/13 源文件，1237 行），收官 `dsh-llm` 全包 13/13：

1. `packages/llm/llm/src/index.ts`（blob `2f4299d8cdd5885e0d1610272958121af87787bb`，`scc_deferred_sources = []`）

同时在 `packages/llm/llm/pac.at` 增量引入 `dsh_typert_protocol` 依赖（`../../typert/protocol`），并同步更新 `PLAN_SPECS["046"].auto_pac_deps`、`PLAN_SPECS["047"].auto_pac_deps` 与 `PLAN_SPECS["048"].auto_pac_deps` 以保持跨期回归全绿。

## 冻结上游规格（Vitest）

- `packages/llm/llm/tests/service.spec.ts`
- `packages/llm/llm/tests/api-key.spec.ts`
- `packages/llm/llm/tests/topology.spec.ts`
- 合计：**`139/139`** 通过、`0` 跳过。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 048 --repo D:/github/deepseek-harness` 通过，且 `scc_deferred_sources == []`（已通过，`symbols=16`）。
2. `python -B tools/dsh/verify.py compare 048 --repo D:/github/deepseek-harness` 通过（`vitest=139/139`, `vitest_pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`）（已通过）。
3. `python -B -m unittest tests/test_dsh_048_llm_index.py -v` 全绿（含 2 项源锁/桶越权负控 + 4 项语义变异负控）（已通过）。
4. 跨期回归（`compare 046`、`compare 047`、`compare 044`、`compare 027`、`tests/test_dsh_011_verify_contract.py`）与 `wt-guard.ps1` (`clean`) 通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`（已通过）。

## 设计与已知边界说明

- `PLAN_SPECS["048"].ts_typeprobe_exact_optional = False`：`tools/dsh/probes/llm-index-types.ts` 传递引入 `vendor/cordis/src/{events,logger,reflect,registry}.ts` 与 `vendor/schemastery/src/index.ts`，其在 `exactOptionalPropertyTypes: true` 下产生 `TS2322` / `TS2375` / `TS2379` / `TS2412`，故与 `043`/`044`/`046`/`047` 一致保持关闭（`PLAN_SPECS["045"]` 仍保持 `True`）。
- `index.at` 通过 `dsh_typert_protocol.index` 继承 `TypertRemoteService` 并挂载 `Remote` 方法元数据（`listProviders`、`listConfigurableProviders`、`remoteDiscoverModels` 导出名 `discoverModels`），通过 `cordis.index` 使用 `Fiber.effect`、`events.dispatch('emit', ['llm/adapters-updated'])` 与 `ctx.waterfall(this, 'llm/stream', ...)`。
