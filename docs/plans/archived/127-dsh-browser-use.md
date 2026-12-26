# PLAN-127 · `@deepseek-ai/dsh-browser-use` 独占式浏览器操控提供方注册表（**2/2 完整包**）

- **状态**：已完成并归档（2026-12-26）
- **基线提交**：`28d8449`（`main`）
- **实施提交**：`16f6bd4`（`plan-127-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `027`, `034`

## 目标

移植 `@deepseek-ai/dsh-browser-use` 全部 2 个源码文件（`src/brand.ts`、`src/index.ts`），闭合独占式 `ctx.browserUse` 服务注册表（4 个下游包前置）。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/browser-use/browser-use/pac.at`
   - `packages/browser-use/browser-use/src/{brand,index}.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/browser-use/browser-use/src/{brand,index}.toml`（含诚实 `[gaps]` 声明）
   - `upstream/dsh.lock`：`[leaves."127"]` + `[[leaves."127".scc_peer_sources]]`，`scc_deferred_sources = []`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["127"]`（`expected_vitest_count=2`, `expected_auto_cases=4`）
   - `tools/dsh/probes/dsh-browser-use{,-types}.ts`
   - `packages/browser-use/browser-use/tests/dsh_browser_use.spec.at`
   - `tests/test_dsh_127_browser_use.py`（含 5 项语义变异）

## 验收结果

- `check-source 127`：PASS（`manifests=397 vendor=9 symbols=2`）
- `tests.test_dsh_127_browser_use`：`Ran 4 tests in 1329.103s OK`（`test_01` / `test_02` / `test_03` 5/5 变异击杀 / `test_04` `compare 127` 全绿）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 2`
