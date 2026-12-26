# PLAN-136 · `@deepseek-ai/dsh-persona` 作用域人设行插件（**1/1 完整包**）

- **状态**：已完成并归档（2026-12-26）
- **基线提交**：`9f919a7`（`main`）
- **实施提交**：`5167fa0`（`plan-136-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `049`

## 目标

移植 `@deepseek-ai/dsh-persona` 全部 1 个源码文件（`src/index.ts`），闭合 `PERSONA_PREFIX_SECTION`/`PERSONA_SUFFIX_SECTION` 重导出、`name`、`inject`、`Config` schema 与 `apply`（作用域前缀/后缀覆写、`complete: true` 独占、`suffix ?? ""` 回退、`includeRuntimeContext: false` 上下文抑制与卸载恢复）。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/preset/persona/pac.at`
   - `packages/preset/persona/src/index.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/preset/persona/src/index.toml`（含诚实 `[gaps]` 声明）
   - `upstream/dsh.lock`：`[leaves."136"]`，`scc_deferred_sources = []`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["136"]`（`expected_vitest_count=12`, `expected_auto_cases=4`）
   - `tools/dsh/probes/dsh-persona{,-types}.ts`
   - `packages/preset/persona/tests/dsh_persona.spec.at`
   - `tests/test_dsh_136_persona.py`（含 5 项语义变异）

## 验收结果

- `check-source 136`：PASS（`manifests=397 vendor=9 symbols=6`）
- `compare 136`：PASS（`vitest=12/12 auto_cases=4 traces=8 bin_sha256=dfb20aed03f2952e`）
- `tests.test_dsh_136_persona`：`Ran 4 tests in 624.929s OK`（5/5 变异以 `"TS vs Auto divergence"` 击杀）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 2`
