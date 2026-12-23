# PLAN-095: `@deepseek-ai/dsh-tool-executor-native`

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-tool-executor-native` (`packages/core/tool-executor-native`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/index.ts` (1/1)
- 测试文件: 无上游单测（双端探针覆盖）
- 目标包: `packages/core/tool-executor-native` (`dsh_tool_executor_native`)
- 运行时依赖: `cosmokit`, `schemastery`, `cordis`, `dsh_tools` (`index` + `pipeline`)
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`）

## 目标与验收

1. 逐字镜像 `NativeToolExecutor`（默认 `maxParallel = () => 10`、`describe()` 映射 `project_tool_schema(def, false)`、`execute()` 委托 `execute_tool_batch(input, pipeline, max_parallel)`）、`PLUGIN_NAME = "native-tool-executor"`、`plugin_inject()` (`["tools"]`) 与 `apply(ctx)`。
2. `check-source 095` 通过，无 `scc_deferred_sources`。
3. `compare 095` 通过：`vitest=skip(probe)`、`type_probe=0`、`auto_cases=4 == ts_cases`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`（`case_3` 默认 `max_active=2`、自定义 `() => 1` 时 `max_active=1`）。
4. `tests/test_dsh_095_tool_executor_native.py` `3/3 OK`（2 个负例 + 5/5 非等价语义变异被杀），`tests/test_dsh_011_verify_contract.py` `4/4 OK`。
5. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`。
