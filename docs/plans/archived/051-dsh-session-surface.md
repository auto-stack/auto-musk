# PLAN-051 · `@deepseek-ai/dsh-session` Surface 层视图、事件元数据校验、投影与增量管理器（R4-B，第 2/3 片）

> 对应架构：[设计 014](../designs/014-native-harness.md#r4--核心能力协议底座session-v4llm-与-agent-loop) · [移植路线](../roadmaps/native-harness.md#r4-b--llm-与会话底座)
> 前置依赖：`PLAN-050`（`dsh-session` 第 1/3 片）
> 冻结上游基线：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）

## 目标与范围

以零 `.rs`、零 `use.rs`、零 `extern "C"` 纯 Auto 在 `D:/autostack/.wt/musk-051/auto-musk` 交付 `@deepseek-ai/dsh-session` 的 Surface 层（第 2/3 片，1 源文件，758 行）：

1. `packages/core/session/src/surface.ts`（758L，blob `7a13bc1d7c1c87bae96a52ed7b160f8d6a635e3c`）

延后到 `PLAN-052`（`scc_deferred_sources`）：
- `packages/core/session/src/preparation.ts`（49L）
- `packages/core/session/src/index.ts`（1,555L）

## 冻结上游规格（Vitest）

- `packages/core/session/tests/surface.spec.ts`（blob `6cfd059cd343e8ed26e21af079c754014ac0f0cb`）
- `packages/core/session/tests/message-projections.spec.ts`（blob `45c346e36473299e666bdcc9fd149aaf86df9502`）
- 合计：**`75/75`** 通过、`0` 跳过。
- 说明：两份规格均通过 `@deepseek-ai/dsh-session` 入口构造 `Session`，在 `compare 051` 中于固定 RC5 上游 Vitest 运行；本片通过双端探针 `tools/dsh/probes/session-surface.ts` 直接对 `surface.ts` 全部导出与分支做 1:1 轨迹对照。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 051 --repo D:/github/deepseek-harness` 通过，`scc_deferred_sources` 精确列出 `preparation.ts` 与 `index.ts`。
2. `python -B tools/dsh/verify.py compare 051 --repo D:/github/deepseek-harness` 通过（`vitest_pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`）。
3. `python -B -m unittest tests/test_dsh_051_session_surface.py -v` 全绿（含 2 项源锁/桶越权负控 + 4 项语义变异负控）。
4. 跨期回归（`compare 050`、`compare 049`、`compare 048`、`compare 027`、`tests/test_dsh_011_verify_contract.py`）与 `wt-guard.ps1` (`clean`) 通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与已知边界说明

- `PLAN_SPECS["051"].ts_typeprobe_exact_optional = False`：与 `PLAN_SPECS["046"]`–`["050"]` 保持一致（`cordis`/`schemastery` 传递类型问题）。
- `projectedMessages` 在 Auto 中以 `JsVal` plain object（十进制 `seq` 字符串键）存储，便于与 `JsVal` 调用方与投影回调交互，并保持 `derive_event_message` / `SurfaceManager` 无缝复用。
- `SurfaceManager.prepare_batch` 返回已校验隔离折叠计划 `JsVal` 包装（或 `prepare_batch_plan` + `commit_batch_plan`）；`SurfaceCallable` 严格保持 `<= 2` 字段。
- 全部跨包依赖仅经桶入口 `<pkg>.index.*` 导入。
