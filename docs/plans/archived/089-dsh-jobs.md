# PLAN-089: `@deepseek-ai/dsh-jobs`（后台任务服务接缝、错误分类与归档准入）

- 状态：已完成
- 阶段：R4-G · 网络代理与会话增强
- 上游基线：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- 整包闭合：`6/6`（`packages/jobs/jobs/src/{brand,error,view,types,archive-admission,index}.ts`，`scc_deferred_sources = []`）
- 前置计划：`PLAN-002`, `PLAN-010`, `PLAN-022`, `PLAN-027`, `PLAN-052`, `PLAN-075`

## 范围

1. `packages/jobs/jobs/pac.at`：纯 Auto 包 `dsh_jobs`，运行时依赖 `cosmokit`、`schemastery`、`cordis`、`dsh_error`。
2. `packages/jobs/jobs/src/{brand,error,job_view,types,archive_admission,index}.at`：`job_id`、`JOB_ERROR_CODES`（7 项）/`make_job_error`（基于 `HarnessError`）、`install_job_archive_admission`（`workspace/session-activity` 与 `workspace/session-stop` 隔离告警）、`JobRegistry`（直接实例化围栏）。
3. `packages/jobs/jobs/tests/jobs.spec.at`、`tools/dsh/probes/jobs{,-types}.ts`、`upstream/maps/packages/jobs/jobs/src/*.toml`、`tests/test_dsh_089_jobs.py`（2 负例 + 5 语义变异）。
4. `upstream/dsh.lock` 与 `tools/dsh/verify.py` 注册 `089`（Vitest `15/15`）。
