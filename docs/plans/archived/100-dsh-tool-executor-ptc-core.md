# PLAN-100: `@deepseek-ai/dsh-tool-executor-ptc` 核心与 SDK 生成器（第 1/2 片，7/10）

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-tool-executor-ptc` (`packages/core/tool-executor-ptc`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/{types,errors,config,runtime-types,client,ts-types,py-types}.ts`（7/10；剩余 3 文件 `ptc-calls.ts`/`ptc.ts`/`index.ts` 推迟至 `PLAN-101`）
- 测试文件: `tests/{ts-types,py-types}.spec.ts`
- 目标包: `packages/core/tool-executor-ptc` (`dsh_tool_executor_ptc`)
- 运行时依赖: `cosmokit`, `schemastery`, `cordis`, `dsh_brand`, `util_values`, `dsh_timeout`, `dsh_llm`, `dsh_scope`, `dsh_session`, `dsh_tools`, `dsh_sandbox`, `dsh_ptc_runtime`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`）

## 目标与验收

1. 逐字镜像事件与日志类型壳（`types.ts`/`runtime-types.ts`/`client.ts`）、错误子类（`ToolCallLimitExceededError`/`CodeRunFailedError`/`CodeResetFailedError`）、Schemastery 配置（`config.ts`）、迭代栈 TypeScript SDK 生成器（`ts-types.ts`）与迭代栈 Python SDK 生成器（`py-types.ts`，含精确 `BigInt` 大整数十进制格式化、NFKC/Hangul 组合、`TypedDict` 命名与上限、`MAX_LIST_NESTING = 180`、控制字符转义）。
2. `check-source 100` 通过，并准确声明 3 项 `scc_deferred_sources`。
3. `compare 100` 通过：Vitest `66/66`、`pending=0`、`type_probe=0`、`auto_cases=4 == ts_cases`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`。
4. `tests/test_dsh_100_tool_executor_ptc_core.py` `3/3 OK`（2 负例 + 5/5 非等价变异被杀），`tests/test_dsh_011_verify_contract.py` `4/4 OK`。
5. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`。
