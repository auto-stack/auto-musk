# PLAN-124 · `@deepseek-ai/dsh-deepseek-account` 主服务（第 2/2 片，闭合 **8/8**）

- **状态**：已完成并归档（2026-12-25）
- **基线提交**：`2cbbb7f`（`main`）
- **实施提交**：`3649b8a`（`plan-124-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `036`, `044`, `048`, `056`, `080`, `121`, `122`, `123`

## 目标

移植 `@deepseek-ai/dsh-deepseek-account` 主服务 `src/index.ts`（821 行，blob `8dddec9074f3de43e61bf1025a3cfe54ff48c353`），清空 `scc_deferred_sources`，完成 `@deepseek-ai/dsh-deepseek-account` **8/8** 完整闭合，直接解锁 `PLAN-125`（`@deepseek-ai/dsh-llm-deepseek-account`）。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/credentials/deepseek-account/pac.at`（新增 `util_crypto`, `atomic_write`, `dsh_typert_protocol`, `dsh_credentials`, `dsh_authorization`, `dsh_host_webserver`）
   - `packages/credentials/deepseek-account/src/index.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/credentials/deepseek-account/src/index.toml`（含诚实 `[gaps]` 声明）
   - `upstream/dsh.lock`：`[leaves."124"]`，`scc_deferred_sources = []`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：新增 `PlanSpec.vitest_extra_args` 字段、`PLAN_SPECS["124"]`（`expected_vitest_count=269`, `vitest_extra_args=("--no-file-parallelism", "--maxWorkers=1", "--retry=2")`），同步补齐 `PLAN_SPECS["123"].auto_pac_deps` 传递依赖
   - `tools/dsh/probes/dsh-deepseek-account{,-types}.ts`
   - `packages/credentials/deepseek-account/tests/dsh_deepseek_account.spec.at`
   - `tests/test_dsh_124_deepseek_account.py`（含 5 项语义变异，变异 #4 成对移除 `rejectToken` + `expireCredential` TOCTOU 双重守卫）

## 验收结果

- `check-source 124`：PASS（`manifests=397 vendor=9 symbols=2`）
- `compare 124`：PASS（`vitest=269/269 auto_cases=4 traces=8 bin_sha256=534b846ca88eb100`）
- 零回归 `compare 123`：PASS（`vitest=17/17 auto_cases=4 traces=8 bin_sha256=01a9e0a7d54aef7a`）
- `tests.test_dsh_124_deepseek_account`：`test_01` / `test_02` / `test_04` 通过；`test_03_mutations_killed` 5/5 变异全部因 `"TS vs Auto divergence"` 击杀（`Ran 1 test in 1314.320s OK`）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 8`
