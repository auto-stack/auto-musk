# PLAN-096: `@deepseek-ai/dsh-permission-presets`

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-permission-presets` (`packages/interaction/permission-presets`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/types.ts`、`src/client.ts`、`src/index.ts` (3/3)
- 测试文件: `tests/permission-presets.spec.ts`、`tests/initialization.spec.ts`、`tests/projection.spec.ts`
- 目标包: `packages/interaction/permission-presets` (`dsh_permission_presets`)
- 运行时依赖: `cosmokit`, `schemastery`, `cordis`, `dsh_typert_protocol`, `dsh_commands`, `dsh_sandbox_policy`, `dsh_user_approval`
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`）

## 目标与验收

1. 逐字镜像 `PresetOption`/`PermissionCatalog`/`PermissionSelection`、`CUSTOM_PRESET`/`AUTO_PRESET`、严格 4 键 `permissionStateSchema`、`applyPermissionEvent` 与 `PermissionPresetService`（继承 `TypertRemoteService`、`@Remote('catalog')`、`names`/`defaultPreset` 动态 getter 代理、`registerAuto`、`emitCatalogChanged` 异常隔离、`/permission` 命令与 `permissions` v2 投影）。
2. `check-source 096` 通过，无 `scc_deferred_sources`。
3. `compare 096` 通过：Vitest `45/45`、`pending=0`、`type_probe=0`、`auto_cases=4 == ts_cases`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`。
4. `tests/test_dsh_096_permission_presets.py` `3/3 OK`（2 个负例 + 5/5 非等价语义变异被杀），`tests/test_dsh_011_verify_contract.py` `4/4 OK`。
5. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`。
