# PLAN-121 · `@deepseek-ai/dsh-authorization`（2/2 完整包）

- **状态**：已完成并归档（2026-12-25）
- **基线提交**：`54e9b16`（`main`）
- **实施提交**：`68c8000ac4c60aa790ce9b8146f962c2cefddebd`（`plan-121-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `027`, `048`, `080`

## 目标

完整移植 `@deepseek-ai/dsh-authorization`（`src/types.ts`、`src/index.ts`），作为 `@deepseek-ai/dsh-deepseek-account` 与 `@deepseek-ai/dsh-llm-deepseek-account` 的第一个前置依赖。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/credentials/authorization/pac.at`
   - `packages/credentials/authorization/src/types.at`（镜像 `src/types.ts` blob `32e55615c2e9c6a2bbfdaf1d68dc9abc21448c89`）
   - `packages/credentials/authorization/src/index.at`（镜像 `src/index.ts` blob `f54e04896ae8ceb5b11ba0478e5eb9d870539866`）
2. **来源映射与锁文件**：
   - `upstream/maps/packages/credentials/authorization/src/{types,index}.toml`
   - `upstream/dsh.lock`：`[leaves."121"]`，`scc_deferred_sources = []`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["121"]`（`expected_vitest_count=28`）
   - `tools/dsh/probes/dsh-authorization{,-types}.ts`
   - `packages/credentials/authorization/tests/dsh_authorization.spec.at`
   - `tests/test_dsh_121_authorization.py`（含 5 项语义变异）

## 验收结果

- `check-source 121`：PASS（`manifests=397 vendor=9 symbols=5`）
- `compare 121`：PASS（`vitest=28/28 auto_cases=4 traces=8 bin_sha256=6b5d70f39d238d97`）
- `tests.test_dsh_121_authorization`：`test_01` / `test_02` / `test_03`（5/5 变异击杀）/ `test_04` 全绿
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 6`
