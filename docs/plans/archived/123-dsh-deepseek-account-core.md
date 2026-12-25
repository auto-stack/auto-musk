# PLAN-123 · `@deepseek-ai/dsh-deepseek-account` 核心模块（第 1/2 片，7/8）

- **状态**：已完成并归档（2026-12-25）
- **基线提交**：`09c64a1`（`main`）
- **实施提交**：`a13deaf`（`plan-123-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `036`, `048`, `056`

## 目标

移植 `@deepseek-ai/dsh-deepseek-account` 全部 7 个核心模块（`src/{types,client-metadata,protocol,details,notifications,account-tasks,logout}.ts`），仅将 `src/index.ts`（821 行）推迟至 `PLAN-124` 闭合 8/8。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/credentials/deepseek-account/pac.at`
   - `packages/credentials/deepseek-account/src/{types,client_metadata,protocol,details,notifications,account_tasks,logout}.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/credentials/deepseek-account/src/{types,client-metadata,protocol,details,notifications,account-tasks,logout}.toml`
   - `upstream/dsh.lock`：`[leaves."123"]`，`scc_deferred_sources = ["packages/credentials/deepseek-account/src/index.ts"]`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["123"]`（`expected_vitest_count=17`）
   - `tools/dsh/probes/dsh-deepseek-account-core{,-types}.ts`
   - `packages/credentials/deepseek-account/tests/dsh_deepseek_account_core.spec.at`
   - `tests/test_dsh_123_deepseek_account_core.py`（含 5 项语义变异）

## 验收结果

- `check-source 123`：PASS（`manifests=397 vendor=9 symbols=27`）
- `compare 123`：PASS（`vitest=17/17 auto_cases=4 traces=8 bin_sha256=6122f54ae4e68679`）
- `tests.test_dsh_123_deepseek_account_core`：`Ran 4 tests in 1073.196s OK`（`test_01` / `test_02` / `test_03` 5/5 变异击杀 / `test_04` 全绿）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 6`
