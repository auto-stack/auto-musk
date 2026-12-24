# PLAN-103: `@deepseek-ai/dsh-agent-preset-registry` 挂载与注册表服务（第 2/2 片，闭合 8/8）

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-agent-preset-registry` (`packages/preset/agent-preset-registry`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/{mount,index}.ts`（剩余 2/8，整包 8/8 闭合，`scc_deferred_sources = []`）
- 测试文件: `tests/{registry,mount,tool-executors}.spec.ts`
- 目标包: `packages/preset/agent-preset-registry` (`dsh_agent_preset_registry`)
- 运行时依赖: `cosmokit`, `schemastery`, `cordis`, `loader`, `include`, `app_boot`, `dsh_scope`, `dsh_typert_protocol`, `dsh_session`, `dsh_session_projection`, `dsh_agent`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`）

## 目标与验收

1. 逐字镜像 `mount.ts`（`PresetTree` 所有者 `subtree`/`subgroup` 保留与空 `commit`、`PresetMount`/`RowAudit`、`withinFiber` 对象身份、`leakedServices`/`serviceForMount`、`auditRows` 含 `AggregateError`/`cause: AggregateError` 递归渲染、`mountPreset` 作用域/泄露审计）与 `index.ts`（`AgentPresetRegistry` 继承 `TypertRemoteService`、动态 `defaultId` 代理与 `selectedDefault` volatile、`@Remote` `exportName`、`register`/`unregister` 幂等、`diagnostic` 宿主等待重审、`retain` 竞态重检、`bind`/`join`/`rebind`/`collect`、`composeFrom` 跨注册表检查、`recompose` 工具变更异常隔离、`select` 串行化与回合锁、`acquireScope` `Symbol.asyncDispose`、`compositionInventory` 未激活 `!!js` 不执行、完整桶重导出）。
2. `check-source 103` 通过，且 `scc_deferred_sources = []`。
3. `compare 103` 通过：Vitest `44/44`、`pending=0`、`type_probe=0`、`auto_cases=4 == ts_cases`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`、`auto_rt_budget=33554432`。
4. `tests/test_dsh_103_agent_preset_registry.py` + `tests/test_dsh_011_verify_contract.py` `7/7 OK`（2 负例 + 5/5 非等价变异被杀）。
5. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`。
