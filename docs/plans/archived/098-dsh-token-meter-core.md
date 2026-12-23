# PLAN-098: `@deepseek-ai/dsh-token-meter` 核心计算（第 1/2 片）

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-token-meter` (`packages/llm/token-meter`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/{estimate,types,projection,turn-usage,client,surface-fold,route-pricing}.ts` (7/12；剩余 5 文件推迟至 `PLAN-099`)
- 测试文件: `tests/turn-usage.spec.ts`
- 目标包: `packages/llm/token-meter` (`dsh_token_meter`)
- 运行时依赖: `cosmokit`, `schemastery`, `cordis`, `util_values`, `dsh_llm`, `dsh_session`, `dsh_session_projection`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`）

## 目标与验收

1. 逐字镜像固定密度启发式估值（`estimate.ts`）、核心类型与客户端入口（`types.ts`/`projection.ts`/`client.ts`）、`planSurfaceTokens`/`commitSurfaceTokens` 表面折叠（`surface-fold.ts`）、`priceSurface` 路由图片/文件重定价（`route-pricing.ts`）与 `deriveTurnTokenUsage` 精确回合用量状态机（`turn-usage.ts`，含 `i64` 安全整数溢出失败关闭）。
2. `check-source 098` 通过，并准确声明 5 项 `scc_deferred_sources`。
3. `compare 098` 通过：Vitest `47/47`、`pending=0`、`type_probe=0`、`auto_cases=4 == ts_cases`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`。
4. `tests/test_dsh_098_token_meter_core.py` `3/3 OK`（2 个负例 + 5/5 非等价语义变异被杀），`tests/test_dsh_011_verify_contract.py` `4/4 OK`。
5. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`。
