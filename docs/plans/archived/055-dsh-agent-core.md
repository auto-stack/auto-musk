# PLAN-055 · `@deepseek-ai/dsh-agent` 类型、消费统计、归档准入、派发器、边界投影与模型选择（第 1/2 片）

- **状态**：已完成
- **包名**：`@deepseek-ai/dsh-agent`（`7/8` 源文件；`scc_deferred_sources = ["packages/core/agent/src/index.ts"]`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-034`, `PLAN-036`, `PLAN-043`, `PLAN-046`, `PLAN-048`, `PLAN-052`, `PLAN-053`
- **worktree / 分支**：`D:/autostack/.wt/musk-055/auto-musk` / `plan-055-dev`

## 目标源文件

1. `packages/core/agent/src/types.ts`（109L，blob `06d2c88ab1e5ada455214555aaae542077caa571`）
2. `packages/core/agent/src/runtime-types.ts`（406L，blob `7012dfdf50b7c78b07697fbe0cdc9defec7bb957`）
3. `packages/core/agent/src/archive-admission.ts`（36L，blob `583216b1266cfd7e04fe3ae9ec2555f29fdf9987`）
4. `packages/core/agent/src/consumed-work.ts`（105L，blob `55da0dbb5e716a68a664a5d8f1ac89f66f83232c`）
5. `packages/core/agent/src/dispatch.ts`（165L，blob `03fd952ac554c3ce4cc6dd94252195e8304f6d46`）
6. `packages/core/agent/src/projection.ts`（56L，blob `a3414561c5bb6a1433e95627b55200c5d6e5c167`）
7. `packages/core/agent/src/model-selection.ts`（159L，blob `81a3019266342a0d23c98bf34287c1871d3f4e0c`）

## 冻结上游规格（Vitest）

- `packages/core/agent/tests/model-selection.spec.ts`（blob `efb8877984a5b2680677d6ebaf0c12a97bde8ecc`）
- `packages/core/agent/tests/consumed-work.spec.ts`（blob `26808c5c813f9e6da0fe4e9296ef0e1cbb8a96ae`）
- `packages/core/agent/tests/archive-admission.spec.ts`（blob `10aac5a4f5d56b40a4c5fe39dc92cab183bea512`）

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 055 --repo D:/github/deepseek-harness` 通过，`scc_deferred_sources == ["packages/core/agent/src/index.ts"]`。
2. `python -B tools/dsh/verify.py compare 055 --repo D:/github/deepseek-harness` 通过（`vitest=22/22`, `vitest_pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`）。
3. `python -B -m unittest tests/test_dsh_055_agent_core.py -v` 全绿（含 2 项源锁/桶越权负控 + 4 项语义变异负控）。
4. 跨期回归（`compare 054`、`compare 053`、`compare 052`、`compare 049`、`compare 048`、`compare 027`、`tests/test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与已知边界说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"`，全部跨包依赖仅经桶入口 `<pkg>.index.*` 导入，全部 `JsCallable <= 2` 字段，严格使用 `vendor/cosmokit/src/misc.at` 精确 `TAG_*` 常量（`TAG_FLOAT=13`, `TAG_POS_INF=14`, `TAG_NEG_INF=15`）。
- `PLAN_SPECS["055"].ts_typeprobe_exact_optional = False`：与 `PLAN_SPECS["046"]`–`["054"]` 一致（传递引入 `vendor/cordis` / `vendor/schemastery`）。
- `index.ts`（`AgentRegistry`、异步发起者边界与入口桶）推迟到 `PLAN-056`（第 2/2 片）闭合 `dsh-agent` 8/8。
