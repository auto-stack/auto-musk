# PLAN-126 · `@deepseek-ai/dsh-computer-use` 独占式计算机操控提供方注册表（**2/2 完整包**）

- **状态**：已完成并归档（2026-12-26）
- **基线提交**：`83352ca`（`main`）
- **实施提交**：`70c66a0`（`plan-126-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `027`, `034`

## 目标

移植 `@deepseek-ai/dsh-computer-use` 全部 2 个源码文件（`src/brand.ts`、`src/index.ts`），闭合独占式 `ctx.computerUse` 服务注册表（5 个下游包前置）。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/computer-use/computer-use/pac.at`
   - `packages/computer-use/computer-use/src/{brand,index}.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/computer-use/computer-use/src/{brand,index}.toml`（含诚实 `[gaps]` 声明）
   - `upstream/dsh.lock`：`[leaves."126"]` + `[[leaves."126".scc_peer_sources]]`，`scc_deferred_sources = []`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["126"]`（`expected_vitest_count=2`, `expected_auto_cases=4`）
   - `tools/dsh/probes/dsh-computer-use{,-types}.ts`
   - `packages/computer-use/computer-use/tests/dsh_computer_use.spec.at`
   - `tests/test_dsh_126_computer_use.py`（含 5 项语义变异）

## 验收结果

- `check-source 126`：PASS（`manifests=397 vendor=9 symbols=2`）
- `tests.test_dsh_126_computer_use`：`Ran 4 tests in 1500.880s OK`（`test_01` / `test_02` / `test_03` 5/5 变异击杀 / `test_04` `compare 126` 全绿）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 3`
