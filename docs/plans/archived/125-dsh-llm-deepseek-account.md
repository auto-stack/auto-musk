# PLAN-125 · `@deepseek-ai/dsh-llm-deepseek-account` 账号模型提供方（**2/2 完整包**）

- **状态**：已完成并归档（2026-12-26）
- **基线提交**：`1ea3deb`（`main`）
- **实施提交**：`112c12d`（`plan-125-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `030`, `034`, `048`, `080`, `119`, `124`

## 目标

移植 `@deepseek-ai/dsh-llm-deepseek-account` 全部 2 个源码文件（`src/config.ts`、`src/index.ts`）与 3 个上游 Vitest 套件（`config.spec.ts`、`provider.spec.ts`、`account-quota.spec.ts`，共 27 条），闭合账号路由从授权、凭证到模型提供方的完整依赖链。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/llm/llm-deepseek-account/pac.at`
   - `packages/llm/llm-deepseek-account/src/{config,index}.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/llm/llm-deepseek-account/src/{config,index}.toml`（含诚实 `[gaps]` 声明）
   - `upstream/dsh.lock`：`[leaves."125"]` + `[[leaves."125".scc_peer_sources]]`，`scc_deferred_sources = []`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["125"]`（`expected_vitest_count=27`, `vitest_extra_args=("--no-file-parallelism", "--maxWorkers=1", "--retry=2")`）
   - `tools/dsh/probes/llm-deepseek-account{,-types}.ts`
   - `packages/llm/llm-deepseek-account/tests/llm_deepseek_account.spec.at`
   - `tests/test_dsh_125_llm_deepseek_account.py`（含 5 项语义变异，全部断言 `rc != 0` 且 `"TS vs Auto divergence"`）

## 验收结果

- `check-source 125`：PASS（`manifests=397 vendor=9 symbols=6`）
- `compare 125`：PASS（`vitest=27/27 auto_cases=4 traces=8 bin_sha256=df4eb7ac10c0359d`）
- `tests.test_dsh_125_llm_deepseek_account`：`Ran 4 tests in 2312.292s OK`（`test_01` / `test_02` / `test_03` 5/5 变异击杀 / `test_04` 全绿）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 3`
