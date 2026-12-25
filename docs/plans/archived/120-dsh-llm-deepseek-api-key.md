# PLAN-120 · `@deepseek-ai/dsh-llm-deepseek-api-key`（2/2 完整包）

- **状态**：已完成并归档（2026-12-25）
- **基线提交**：`1e50f6c`（`main`）
- **实施提交**：`ee4b797805cfd117669c89b88c4f8024c33dedb8`（`plan-120-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `030`, `034`, `048`, `080`, `119`

## 目标

完整移植 `@deepseek-ai/dsh-llm-deepseek-api-key`（`src/config.ts`、`src/index.ts`），闭合该包 2/2 源文件与全部 3 份上游测试（`config.spec.ts`、`discovery.spec.ts`、`listing.spec.ts`）。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/llm/llm-deepseek-api-key/pac.at`
   - `packages/llm/llm-deepseek-api-key/src/config.at`（镜像 `src/config.ts` blob `a05b6c2f5ad4e33ee7e1509b8a1b4db3bacf37b9`）
   - `packages/llm/llm-deepseek-api-key/src/index.at`（镜像 `src/index.ts` blob `ac0f4753c57babed438543afae85b3a4a97554aa`）
2. **来源映射与锁文件**：
   - `upstream/maps/packages/llm/llm-deepseek-api-key/src/{config,index}.toml`
   - `upstream/dsh.lock`：`[leaves."120"]`，`scc_deferred_sources = []`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["120"]`（`expected_vitest_count=25`，`auto_rt_budget=33_554_432`）
   - `tools/dsh/probes/llm-deepseek-api-key{,-types}.ts`
   - `packages/llm/llm-deepseek-api-key/tests/llm_deepseek_api_key.spec.at`
   - `tests/test_dsh_120_llm_deepseek_api_key.py`（含 5 项语义变异）

## 验收结果

- `check-source 120`：PASS（`manifests=397 vendor=9 symbols=6`）
- `compare 120`：PASS（`vitest=25/25 auto_cases=4 traces=8 bin_sha256=330ab6ebf332878c`）
- `tests.test_dsh_120_llm_deepseek_api_key`：`Ran 4 tests in 1274.834s OK`（5/5 变异击杀）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 5`
