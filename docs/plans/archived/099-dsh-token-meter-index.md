# PLAN-099: `@deepseek-ai/dsh-token-meter` 投影与服务入口（第 2/2 片，整包闭合 12/12）

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-token-meter` (`packages/llm/token-meter`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/{surface-projection,measurement-projection,breakdown-projection,usage-projection,index}.ts`（5/12，与 `PLAN-098` 7/12 合计整包闭合 12/12，`scc_deferred_sources = []`）
- 测试文件: `tests/{token-meter,route-pricing,measurement-projection,context-breakdown-projection,token-usage-projection}.spec.ts`
- 目标包: `packages/llm/token-meter` (`dsh_token_meter`)
- 运行时依赖: `cosmokit`, `schemastery`, `cordis`, `util_values`, `dsh_llm`, `dsh_session`, `dsh_session_projection`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`）

## 目标与验收

1. 逐字镜像 `foldSurfaceProjection`（`surface-projection.ts`）、`measurementProjectionDefinition` / `advanceMeasurement`（`measurement-projection.ts`）、`contextBreakdownProjectionDefinition`（`breakdown-projection.ts`）、`tokenUsageProjectionDefinition` / `contextPressureProjectionDefinition`（`usage-projection.ts`）以及 `TokenMeter` 服务（`index.ts`，含 `Config`/`inject` 声明、4 投影注册链、`session/event` 观察、`contextPressure`/`measure`/`estimateMessage`、锚点复用/失效、不可变 `image/offload` 更新、`deep_freeze` 深拷贝快照及全部公有重导出）。
2. `check-source 099` 通过，且 `scc_deferred_sources = []`。
3. `compare 099` 通过：Vitest `90/90`、`pending=0`、`type_probe=0`、`auto_cases=4 == ts_cases`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`。
4. `tests/test_dsh_099_token_meter_index.py` `3/3 OK`（2 个负例 + 5/5 非等价语义变异被杀），`tests/test_dsh_011_verify_contract.py` `4/4 OK`。
5. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`。
