# PLAN-128 · `@deepseek-ai/dsh-shell-env` 受管 `DSH_*` Shell 环境注册表（**2/2 完整包**）

- **状态**：已完成并归档（2026-12-26）
- **基线提交**：`a435f7c`（`main`）
- **实施提交**：`c127381`（`plan-128-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`002`, `010`, `022`, `027`, `035`, `041`, `048`, `058`, `080`, `083`

## 目标

移植 `@deepseek-ai/dsh-shell-env` 全部 2 个源码文件（`src/error.ts`、`src/index.ts`），闭合受管 `ctx.shellEnv` 环境变量注册表，直接解锁 `dsh-tool-bash` 与 `dsh-tool-pwsh` 等 5 个下游包。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/shell/shell-env/pac.at`
   - `packages/shell/shell-env/src/{error,index}.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/shell/shell-env/src/{error,index}.toml`（含诚实 `[gaps]` 声明）
   - `upstream/dsh.lock`：`[leaves."128"]` + `[[leaves."128".scc_peer_sources]]`，`scc_deferred_sources = []`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["128"]`（`expected_vitest_count=13`, `expected_auto_cases=4`）
   - `tools/dsh/probes/dsh-shell-env{,-types}.ts`
   - `packages/shell/shell-env/tests/dsh_shell_env.spec.at`
   - `tests/test_dsh_128_shell_env.py`（含 5 项语义变异）

## 验收结果

- `check-source 128`：PASS（`manifests=397 vendor=9 symbols=7`）
- `compare 128`：PASS（`vitest=13/13 auto_cases=4 traces=8 bin_sha256=49d1245683cf59c0`）
- `tests.test_dsh_128_shell_env`：`Ran 4 tests in 1504.618s OK`（`test_01` / `test_02` / `test_03` 5/5 变异击杀 / `test_04` 全绿）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 6`
