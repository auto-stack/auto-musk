# PLAN-102: `@deepseek-ai/dsh-agent-preset-registry` 核心模块（第 1/2 片，6/8）

- 状态: 已完成
- 上游包: `@deepseek-ai/dsh-agent-preset-registry` (`packages/preset/agent-preset-registry`)
- 固定提交: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 源码文件: `src/{preset,definition,session,types,display,composition-inventory}.ts`（6/8；`mount.ts`/`index.ts` 推迟至 `PLAN-103`）
- 测试文件: `tests/{display,session}.spec.ts`
- 目标包: `packages/preset/agent-preset-registry` (`dsh_agent_preset_registry`)
- 运行时依赖: `cosmokit`, `schemastery`, `cordis`, `loader`, `dsh_session`
- 顺带上游对齐修复: `vendor/loader/src/config_utils.at`（未绑定标识符抛出 `ReferenceError` 并保留 `typeof <bare-unbound-ident> === "undefined"` 语义，匹配上游 `evaluate()`）
- 实现方式: 纯 Auto（零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`）

## 目标与验收

1. 逐字镜像 `preset`、`definition`（`entryListProblem`）、`session`（`agentPresetProjectionDefinition` 与 `agentPresetSchema`）、`types`、`display`（`isBuiltInPreset`、`presetDisplayText`、`BUILT_IN_PRESET_KEYS`）与 `composition-inventory`（`activeCompositionModules`、`definitionComposition`、`mountedCompositionRows`）。
2. 修复 `vendor/loader/src/config_utils.at` 的未绑定标识符 `ReferenceError` 语义并确保 `PLAN-028`/`029`/`030` 零回归通过。
3. `check-source 102` 通过（`manifests=397`, `vendor=9`, `symbols=21`）。
4. `compare 102` 通过：Vitest `6/6`、`pending=0`、`type_probe=0`、`auto_cases=4 == ts_cases`、`traces=8`、`first_diff=null`、`proof.engine="a2r"`、`legacy_dispatches=0`。
5. `tests/test_dsh_102_agent_preset_registry_core.py` + `tests/test_dsh_011_verify_contract.py` `7/7 OK`（2 负例 + 5/5 非等价变异被杀）。
6. 独立只读复审 `VERDICT: PASS`、`blocking_findings: 0`。
