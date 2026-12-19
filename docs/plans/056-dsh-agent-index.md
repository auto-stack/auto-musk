# PLAN-056 · `@deepseek-ai/dsh-agent` 服务注册表、发起者异步边界与入口桶（第 2/2 片）

- **状态**：进行中
- **包名**：`@deepseek-ai/dsh-agent`（`8/8` 源文件；`scc_deferred_sources = []`，闭合整个 `dsh-agent`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-026`, `PLAN-027`, `PLAN-034`, `PLAN-036`, `PLAN-043`, `PLAN-046`, `PLAN-048`, `PLAN-052`, `PLAN-053`, `PLAN-055`
- **worktree / 分支**：`D:/autostack/.wt/musk-056/auto-musk` / `plan-056-dev`

## 目标源文件

1. `packages/core/agent/src/index.ts`（679L，blob `374be301803f7100b3c349ddd857178817d6eb68`）

## 冻结上游规格（Vitest）

- `packages/core/agent/tests/agent.spec.ts`（blob `c723334855fcad87f6e9f4981e248e51a8bb1eab`）
- `packages/core/agent/tests/agent-initiator.spec.ts`（blob `7b7a5a13bb3f3eb5da483f5f770822de8e005eaa`）

> 范围说明：`packages/core/agent/tests/verify-export-jsdoc.spec.ts`（blob `0f09bf7bc79a18afeb07f5574326a2466eafedc8`）测试仓库级文档脚本 `scripts/verify-export-jsdoc.ts`，而非 `@deepseek-ai/dsh-agent` 运行时语义，因此不纳入本计划的 `PLAN_SPECS["056"]` 运行时对拍。

## 基础设施补齐（`vendor/cordis`）

- 在 `vendor/cordis/src/runtime.at` 增加进程内 `AsyncLocalStorage` 原语（`als_create`, `als_get_store`, `als_run`, `als_disable`）并在微任务/Promise 处理器队列中传播快照，对齐 `node:async_hooks` 的 `AsyncLocalStorage` 异步链路语义。
- 增加品牌 Promise 原语（`promise_is_branded`, `promise_proto_then`），对齐 `node:util/types` `isPromise` 与绕过可覆盖 `.then` 的 `Promise.prototype.then.call`（含 `Symbol.species` 检查）。
- 经 `vendor/cordis/src/fiber.at` 与 `vendor/cordis/src/index.at` 桶再导出。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 056 --repo D:/github/deepseek-harness` 通过，`scc_deferred_sources == []`。
2. `check-source 026`、`check-source 027` 回归通过。
3. `python -B tools/dsh/verify.py compare 056 --repo D:/github/deepseek-harness` 通过（`vitest=28/28`, `vitest_pending=0`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`）。
4. `python -B -m unittest tests/test_dsh_056_agent_index.py -v` 全绿（含 2 项源锁/桶越权负控 + 4 项语义变异负控）。
5. 跨期回归（`compare 055`, `054`, `053`, `052`, `049`, `027`, `tests/test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与已知边界说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"`，全部跨包依赖仅经桶入口 `<pkg>.index.*` 导入，全部 `JsCallable <= 2` 字段，严格使用 `vendor/cosmokit/src/misc.at` 精确 `TAG_*` 常量（`TAG_FLOAT=13`, `TAG_POS_INF=14`, `TAG_NEG_INF=15`）。
- 桶 `packages/core/agent/src/index.at` 对齐 `export type * from './projection.ts'`，不值导出 `turn_boundary_projection_definition`。
- `PLAN_SPECS["056"].ts_typeprobe_exact_optional = False`：与 `PLAN_SPECS["046"]`–`["055"]` 一致（传递引入 `vendor/cordis` / `vendor/schemastery`）。
