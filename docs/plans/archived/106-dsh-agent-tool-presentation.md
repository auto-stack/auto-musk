# PLAN-106: `@deepseek-ai/dsh-agent-tool-presentation` 工具呈现选择器（整包闭合 1/1，闭合 `packages/core/` 10/10）

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-agent-tool-presentation` (`packages/core/agent-tool-presentation`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/index.ts`（1/1 闭合，`scc_deferred_sources = []`）
- 测试文件: `tests/agent-tool-presentation.spec.ts`
- 目标包: `packages/core/agent-tool-presentation` (`dsh_agent_tool_presentation`)
- 运行时依赖: `cosmokit`, `schemastery`, `cordis`, `dsh_tool_executor_native`, `dsh_tool_executor_ptc`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`；跨包仅经 `.index` 桶导入）

## 目标与验收

1. 逐字镜像 `name` (`"tool-presentation"`)、`inject` (`["tools"]`)、`Config`（必选 `'native' | 'ptc'`，拒绝缺失/空对象/非法值，附带 Standard Schema `~standard`）、`apply(ctx, config)`（按 `mode` 挂载 `dsh-tool-executor-native` 或 `dsh-tool-executor-ptc`）及 `agent_tool_presentation_plugin()`。
2. `check-source 106` 与 `compare 106` 全绿（Vitest `7/7`, `pending=0`, `type_probe=0`, `traces=8`, `first_diff=null`, `a2r`, `legacy_dispatches=0`）。
3. `tests/test_dsh_106_agent_tool_presentation.py` + `tests/test_dsh_011_verify_contract.py` `7/7 OK`（2 负例 + 5/5 非等价变异被杀）。
4. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`。
