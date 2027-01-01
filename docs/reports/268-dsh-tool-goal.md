# PLAN-268 交付报告：`@deepseek-ai/dsh-tool-goal`

- **状态**: 已完成（整包闭合 3/3，**闭合 `packages/goal/*` 100%**）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **开发分支提交**: `c86f925`（实现）、`d94414b`（复审文案逐字对齐、`authority.at` 类型守卫与变异 #4 修复）

## 交付范围
纯 Auto 移植 `@deepseek-ai/dsh-tool-goal` 全部 3 个源码模块（零 Rust/FFI）：
- `packages/goal/tool-goal/src/authority.at`（`goal_tool_execution`、`require_direct_human`、`completion_authority`）
- `packages/goal/tool-goal/src/wrapup.at`（`render_wrapup_context`）
- `packages/goal/tool-goal/src/index.at`（`PLUGIN_NAME`、`inject_services`、`config_schema`、`GOAL_VALUE_SCHEMA` `oneOf`、`get_goal`/`create_goal`/`update_goal`、`presentCall`、幂等 `dispose`；复用 `dsh_llm`、`dsh_goal`、`dsh_tools`）

## 验证结果
- `check-source 268`: PASS（`manifests=397 vendor=9 symbols=8`）
- `compare 268`: PASS（`vitest=30/30 auto_cases=3 traces=3 bin_sha256=fb00e7bd26c0f4d1`）
- `unittest tests.test_dsh_268_tool_goal`: **`Ran 4 tests in 1263.872s — OK`**（5/5 变异严格击杀）
- 独立复审: Round 1 `FAIL` → 修复后 Round 2 **`VERDICT: PASS`（0 阻塞项）**。
- 里程碑：`packages/goal/*`（`goal`、`goal-round-driver`、`command-goal`、`tool-goal`）**100% 闭合**。
