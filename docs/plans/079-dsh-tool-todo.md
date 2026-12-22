# PLAN-079 · `@deepseek-ai/dsh-tool-todo` 待办清单写入工具与站立投影（整包闭合 3/3）

- **状态**：进行中
- **包名**：`@deepseek-ai/dsh-tool-todo`（闭合 `3/3` 源文件；`scc_deferred_sources = []`；解锁 40 个下游包；零 `node:*` 导入）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **前置计划**：`PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-052`, `PLAN-053`, `PLAN-058`
- **worktree / 分支**：`D:/autostack/.wt/musk-079/auto-musk` / `plan-079-dev`

## 目标源文件

1. `packages/todo/tool-todo/src/types.ts`（blob `ab25ec9cf342ea1112c30d9045cf2845acddc8ca`）→ `packages/todo/tool-todo/src/types.at`
2. `packages/todo/tool-todo/src/client.ts`（blob `7bb1655a67d5821163e3fc088194115bedaa1164`）→ `packages/todo/tool-todo/src/client.at`
3. `packages/todo/tool-todo/src/index.ts`（blob `0f59f7be17899156b622d1fb98e6952f1153aa39`）→ `packages/todo/tool-todo/src/index.at`

上游包清单：`packages/todo/tool-todo/package.json`（blob `37e55226bdd1ac3178f58d205512a01727b52328`）。

## 冻结上游规格（Vitest）

- `packages/todo/tool-todo/tests/tool-todo.spec.ts`（blob `1c8f49e2216828c65e3eedf14ae9d9826cca0ec6`）
- `packages/todo/tool-todo/tests/projection.spec.ts`（blob `d277660c116bad5b71bb39c63d82c7c512c3fe10`）
- `packages/todo/tool-todo/tests/integration.spec.ts`（blob `4db57022b61ab0f81f933fa1fac7d65cabaf3b16`）
- `packages/todo/tool-todo/tests/loader-composition.spec.ts`（blob `e6f39365b94f6692ef73dad25c6adc691bb35192`）
- 精确预期用例数：`33/33` 通过（`0` pending：`tool-todo.spec.ts` 22 + `projection.spec.ts` 5 + `integration.spec.ts` 2 + `loader-composition.spec.ts` 4，在 Win32 全绿）。

## 验收门槛

1. `python -B tools/dsh/verify.py check-source 079 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过，`scc_deferred_sources == []`。
2. `python -B tools/dsh/verify.py compare 079 --repo D:/github/deepseek-harness --commit 9c2670d3bce5275e0d1610272958121af87787bb` 通过（精确固定 Vitest 数量、`type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `ts_resolved_imports` 覆盖 `index.ts`）。
3. `python -B -m unittest tests/test_dsh_079_tool_todo.py -v` 全绿（含 2 负控 + 5 语义变异）。
4. 跨期回归（`078`, `058`, `053`, `test_dsh_011_verify_contract.py`）与 `wt-guard.ps1`（`clean`）通过，独立复审 `blocking_findings: 0` 后归档并快进合入 `main`。

## 设计与约定说明

- 纯 Auto 实现，零 `.rs` / 零 `use.rs` / 零 `extern "C"` / 零 `prop_own_value` / 零 `[gaps]`，全部跨包依赖仅经 `<pkg>.index.*` 桶入口导入，全部 `JsCallable <= 2` 字段，严格使用具名 `TAG_*` 常量，全部文件 LF-only（`0` CRLF）。
- `index.at` 完整导出 `PLUGIN_NAME` (`"tool-todo"`)、`tool_todo_inject()` (`["tools", "sessionProjections"]`)、`tool_todo_config_schema()` (`allowParallelInProgress` 必填布尔)、`apply(ctx, config)`（注册 `todos` v2 投影与 `todo_write` 工具）以及 `tool_todo_plugin()` 命名空间插件对象。
