# PLAN-101: `@deepseek-ai/dsh-tool-executor-ptc` 执行器与调用调度（第 2/2 片，闭合 10/10）

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-tool-executor-ptc` (`packages/core/tool-executor-ptc`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/{ptc-calls,ptc,index}.ts`（剩余 3/10，整包 10/10 闭合，`scc_deferred_sources = []`）
- 测试文件: `tests/{ptc-calls,ptc}.spec.ts`
- 目标包: `packages/core/tool-executor-ptc` (`dsh_tool_executor_ptc`)
- 运行时依赖: `cosmokit`, `schemastery`, `cordis`, `dsh_brand`, `util_values`, `dsh_timeout`, `dsh_llm`, `dsh_scope`, `dsh_session`, `dsh_tools`, `dsh_sandbox`, `dsh_ptc_runtime`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`）

## 目标与验收

1. 逐字镜像 `PtcCalls`（`sandbox/mode` 变更中止、前序清理等待、失败 `reset` 保留阻塞至重试成功、插件卸载排空与拒绝晚准入）、`createRunCodeTool`/`requirePtcRuntime`（动态 `description`/`parameters` 代理 getter、无原型 `functions` 命名空间、`stateOwners` `sym_original` 解包、单驱动泳道调度器与日志背压、无损 JSON 参数双快照、迭代栈 JSON 渲染、`ToolCallLimitExceededError`、`HarnessError(TOOL_ABORTED)` 与 `CodeRunFailedError` 文案、升级审批、`output.render`/`presentCall`）及 `PtcExecutor`/`apply`/`PLUGIN_NAME`/`plugin_inject` 与完整入口桶重导出。
2. `check-source 101` 通过，且 `scc_deferred_sources = []`。
3. `compare 101` 通过：Vitest `179/179`、`pending=0`、`type_probe=0`、`auto_cases=4 == ts_cases`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`。
4. `tests/test_dsh_101_tool_executor_ptc.py` `3/3 OK`（2 负例 + 5/5 非等价变异被杀），`tests/test_dsh_011_verify_contract.py` `4/4 OK`。
5. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`。
