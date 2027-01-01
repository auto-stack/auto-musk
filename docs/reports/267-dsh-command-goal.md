# PLAN-267 交付报告：`@deepseek-ai/dsh-command-goal`

- **状态**: 已完成（整包闭合 1/1）
- **上游锚点**: `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **开发分支提交**: `b0bb287` → `187e6bd`（实现）、`42620e7` → `2675fe9`（复审变异 #2 与 `GoalError`/幂等 `dispose` 修复）

## 交付范围
纯 Auto 移植 `@deepseek-ai/dsh-command-goal`（零 Rust/FFI）：
- `packages/goal/command-goal/src/index.at`（`PLUGIN_NAME`、`inject_services`、`/goal` 语法解析与渲染、`GoalError` 严格原型链判定、附件 `followup`、`apply` 幂等 disposer 与 `unloaded` 守卫；复用 `dsh_commands.brand.command_definition_id`、`dsh_llm.message.create_user_message`、`dsh_goal.runtime.js_goal_error_proto`）

## 验证结果
- `check-source 267`: PASS（`manifests=397 vendor=9 symbols=3`）
- `compare 267`: PASS（`vitest=13/13 auto_cases=3 traces=3 bin_sha256=65405348f6cc6385`）
- `unittest tests.test_dsh_267_command_goal`: **`Ran 4 tests in 1976.824s — OK`**（5/5 变异严格击杀）
- 独立复审: Round 1 `FAIL` → 修复后 Round 2 **`VERDICT: PASS`（0 阻塞项）**。
