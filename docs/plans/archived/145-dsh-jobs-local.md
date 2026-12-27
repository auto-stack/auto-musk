# PLAN-145 · `@deepseek-ai/dsh-jobs-local` 进程内后台任务注册表（**4/4 完整包，闭合 `packages/jobs/` 3/3**）

- **状态**：已完成并归档（2026-12-27）
- **基线提交**：`348794d`（`main`）
- **实施提交**：`a8dc2ef`（`plan-145-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `043`, `049`, `052`, `056`, `086`, `089`

## 目标

完整移植 `@deepseek-ai/dsh-jobs-local`（全部 4/4 文件：`src/ring.ts`、`src/events.ts`、`src/pump.ts`、`src/index.ts`），闭合 `packages/jobs/` 全部 3/3 包（`dsh-jobs`、`dsh-tool-jobs`、`dsh-jobs-local`）。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/jobs/jobs-local/pac.at`
   - `packages/jobs/jobs-local/src/{ring,events,pump,index}.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/jobs/jobs-local/src/{ring,events,pump,index}.toml`
   - `upstream/dsh.lock`：`[leaves."145"]`（`scc_shared_targets = []`，`scc_deferred_sources = []`，3 条 `scc_peer_sources`，主 `test`/`test_blob` `jobs.spec.ts`）
3. **验证与变异测试**：
   - `tools/dsh/verify.py`：`ts_typeprobe_cordis_dts` 标志 + `PLAN_SPECS["145"]`（覆盖全部 5 个上游 Vitest 文件，合计 `109` 例）
   - `tools/dsh/probes/dsh-jobs-local{,-types}.ts`
   - `packages/jobs/jobs-local/tests/dsh_jobs_local.spec.at`
   - `tests/test_dsh_145_jobs_local.py`（5 项语义变异）

## 验收结果

- `check-source 145`：PASS（`manifests=397 vendor=9 symbols=18`）
- `compare 145`：PASS（`vitest=109/109 auto_cases=6 traces=12 bin_sha256=936c5bf48ece3683`）
- `test_01`/`test_02`/`test_04`：OK；`test_03_mutations_killed`：`Ran 1 test in 443.780s OK`（5/5 变异以 `"TS vs Auto divergence"` 击杀）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 6`
