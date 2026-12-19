# PLAN-052 · `@deepseek-ai/dsh-session` 会话核心、存储服务与入口桶（R4-B，第 3/3 片，10/10 收官）

> 对应架构：[设计 014](../designs/014-native-harness.md#r4--核心能力协议底座session-v4llm-与-agent-loop) · [移植路线](../roadmaps/native-harness.md#r4-b--llm-与会话底座)
> 前置依赖：`PLAN-010`（`cosmokit`）、`PLAN-022`（`schemastery`）、`PLAN-027`（`cordis`）、`PLAN-034`（`dsh-brand`）、`PLAN-036`（`dsh-util-values`）、`PLAN-043`（`dsh-scope`）、`PLAN-044`（`dsh-typert-protocol`）、`PLAN-048`（`dsh-llm`）、`PLAN-050`、`PLAN-051`
> 冻结上游基线：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）

## 目标与范围

以零 `.rs`、零 `use.rs`、零 `extern "C"` 纯 Auto 在 `D:/autostack/.wt/musk-052/auto-musk` 交付 `@deepseek-ai/dsh-session` 剩余 2 个源文件（第 3/3 片，共 1,604 行），闭合全包 `10/10` 源文件（`scc_deferred_sources = []`）：

1. `packages/core/session/src/preparation.ts`（49L，blob `ee8fe53747671f5fe2661d7c5c2c59a5f0893454`）
2. `packages/core/session/src/index.ts`（1,555L，blob `ea6c337f553c0a5bd0836a47301d59cc16bafa26`）

## 冻结上游规格（Vitest）

- `packages/core/session/tests/session.spec.ts`（blob `ccd152b777a3c337fdba381ccad8914ca6ea07ae`）
- `packages/core/session/tests/append.spec.ts`
- `packages/core/session/tests/canonical-envelopes.spec.ts`
- `packages/core/session/tests/derived-cache.spec.ts`
- `packages/core/session/tests/developer-header.spec.ts`
- `packages/core/session/tests/fork.spec.ts`
- `packages/core/session/tests/plugin-records.spec.ts`
- `packages/core/session/tests/preparation.spec.ts`
- `packages/core/session/tests/properties.spec.ts`
- `packages/core/session/tests/request-header.spec.ts`
- `packages/core/session/tests/scoped.spec.ts`
- `packages/core/session/tests/sequence-types.spec.ts`
- `packages/core/session/tests/store-membership.spec.ts`
- `packages/core/session/tests/tool-history.spec.ts`
- `packages/core/session/tests/typert.spec.ts`
- 说明：`json.spec.ts` 测试 `@deepseek-ai/dsh-util-values`，`gen-persistence-catalog.spec.ts` 测试仓级生成脚本，均不在本包单测范围；`repair.spec.ts` 与 `seq-ranges.spec.ts` 已在 `PLAN-050`（`41/41`）签收，`surface.spec.ts` 与 `message-projections.spec.ts` 已在 `PLAN-051`（`75/75`）签收。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 052 --repo D:/github/deepseek-harness` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 052 --repo D:/github/deepseek-harness` 通过（`vitest=475/475`, `vitest_pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`）。
3. `python -B -m unittest tests/test_dsh_052_session_index.py -v` 全绿（含 2 项源锁/桶越权负控 + 4 项语义变异负控）。
4. 跨期回归（`compare 050`、`compare 051`、`compare 049`、`compare 048`、`compare 043`、`compare 027`、`tests/test_dsh_011_verify_contract.py`）与 `wt-guard.ps1` (`clean`) 通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与已知边界说明

- `packages/core/session/pac.at` 新增 `dep "dsh_scope" { path: "../scope" }`，并同步更新 `PLAN_SPECS["050"]`、`["051"]`、`["052"]` 的 `auto_pac_deps`。
- `PLAN_SPECS["052"].ts_typeprobe_exact_optional = False`：与 `PLAN_SPECS["046"]`–`["051"]` 一致（传递引入 `vendor/cordis` / `vendor/schemastery`）。
- 上游 `index.ts` 唯一 Node 内建依赖为 `node:path.isAbsolute`（L119 `record.cwd` 校验），以纯 Auto `is_absolute_path` 覆盖 POSIX `/` 与 Win32 盘符/UNC 路径。
- `SessionCallable` 严格保持 `<= 2` 字段（`op Str`, `state JsVal`），全部跨包依赖仅经桶入口 `<pkg>.index.*` 导入。
