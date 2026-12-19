# PLAN-057 · `@deepseek-ai/dsh-tools` 错误码、展示类型、事件声明、契约、执行器抽象与 Schema 校验（第 1/2 片）

- **状态**：进行中
- **包名**：`@deepseek-ai/dsh-tools`（`7/10` 源文件；`scc_deferred_sources = ["packages/core/tools/src/batch.ts", "packages/core/tools/src/pipeline.ts", "packages/core/tools/src/index.ts"]`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-034`, `PLAN-036`, `PLAN-043`, `PLAN-046`, `PLAN-048`, `PLAN-052`, `PLAN-053`, `PLAN-056`
- **worktree / 分支**：`D:/autostack/.wt/musk-057/auto-musk` / `plan-057-dev`

## 目标源文件

1. `packages/core/tools/src/error-codes.ts`（24L，blob `1038854a96ee82c05384b6b499def632b119c2f9`）
2. `packages/core/tools/src/presentation.ts`（389L，blob `8d8aa8ac24afc90002abd16c8a157ac2e57a43eb`）
3. `packages/core/tools/src/events.ts`（58L，blob `f736de89084686bc5020079b26cbc174bc2096d2`）
4. `packages/core/tools/src/contracts.ts`（418L，blob `51597b41077a5d1258e1ed16b46c279b5c77904d`）
5. `packages/core/tools/src/executor.ts`（102L，blob `a1bdd2d7a23a16c278cbd9429f38f1163a9f834d`）
6. `packages/core/tools/src/json-schema.ts`（656L，blob `c064fb294c7bb6349befc825699e3dc841766d30`）
7. `packages/core/tools/src/schema.ts`（646L，blob `eb6b6f30f9115d3e5c3f19cd1b6b869b0e2cffb2`）

## 冻结上游规格（Vitest）

- `packages/core/tools/tests/schema.spec.ts`（blob `5e0c1fbb18f67f891995e37c74bb47ae62b87a1f`）
- `packages/core/tools/tests/json-schema.spec.ts`（blob `fc114daa9336aca68d0b63a295c9f00db8100337`）
- `packages/core/tools/tests/execution-signal-types.spec.ts`（blob `95bd182e585ea33825f9f43fe59cbbbb57c1e06a`）

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 057 --repo D:/github/deepseek-harness` 通过，`scc_deferred_sources == ["packages/core/tools/src/batch.ts", "packages/core/tools/src/pipeline.ts", "packages/core/tools/src/index.ts"]`。
2. `python -B tools/dsh/verify.py compare 057 --repo D:/github/deepseek-harness` 通过（`vitest=36/36`, `vitest_pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`）。
3. `python -B -m unittest tests/test_dsh_057_tools_schema.py -v` 全绿（含 2 项源锁/桶越权负控 + 4 项语义变异负控）。
4. 跨期回归（`compare 056`, `055`, `054`, `053`, `052`, `049`, `027`, `tests/test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与已知边界说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"`，全部跨包依赖仅经桶入口 `<pkg>.index.*` 导入，全部 `JsCallable <= 2` 字段，严格使用 `vendor/cosmokit/src/misc.at` 精确 `TAG_*` 常量（`TAG_FLOAT=13`, `TAG_POS_INF=14`, `TAG_NEG_INF=15`, `TAG_HOLE=12`, `TAG_FROZEN_ARRAY=9`）。
- `PLAN_SPECS["057"].ts_typeprobe_exact_optional = False`：与 `PLAN_SPECS["046"]`–`["056"]` 一致（传递引入 `vendor/cordis` / `vendor/schemastery`）。
- `batch.ts`、`pipeline.ts` 与 `index.ts`（`ToolsService`、执行管线与批处理）推迟到 `PLAN-058`（第 2/2 片）闭合 `dsh-tools` 10/10。
