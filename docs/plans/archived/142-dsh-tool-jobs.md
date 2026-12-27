# PLAN-142 · `@deepseek-ai/dsh-tool-jobs` 后台任务控制工具插件（**2/2 完整包**）

- **状态**：已完成并归档（2026-12-27）
- **基线提交**：`f838f41`（`main`）
- **实施提交**：`c8f62a0`（`plan-142-dev`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `048`, `049`, `056`, `058`, `086`, `089`

## 目标

移植 `@deepseek-ai/dsh-tool-jobs` 全部 2 个源码文件（`src/render.ts`、`src/index.ts`），提供面向模型的 `job_output`、`job_list`、`job_kill` 工具、`attachController('tool-jobs')`、`tool:jobs` 系统提示段落、UTF-8 字节预算与截断通知分层、完成通知投递/内联/`maxConsecutiveWakes` 预算与重置、用户插话提前释放等待（`; user steered`）及重复结算抑制。

## 交付清单

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/jobs/tool-jobs/pac.at`
   - `packages/jobs/tool-jobs/src/{render,index}.at`
2. **来源映射与锁文件**：
   - `upstream/maps/packages/jobs/tool-jobs/src/{index,render}.toml`（含诚实 `[gaps]` 声明：`inject_array`、`config_schema`、`weakmap_emulation`）
   - `upstream/dsh.lock`：`[leaves."142"]` + 1 条 `[[leaves."142".scc_peer_sources]]`，`scc_deferred_sources = []`
3. **验证与变异套件**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["142"]`（`expected_vitest_count=88`, `expected_auto_cases=4`）
   - `tools/dsh/probes/dsh-tool-jobs{,-types}.ts`
   - `packages/jobs/tool-jobs/tests/dsh_tool_jobs.spec.at`
   - `tests/test_dsh_142_tool_jobs.py`（含 5 项语义变异）

## 验收结果

- `check-source 142`：PASS（`manifests=397 vendor=9 symbols=8`）
- `compare 142`：PASS（`vitest=88/88 auto_cases=4 traces=8 bin_sha256=3de570a58b0c592a`）
- `test_01`/`test_02`/`test_04`（task-39928）：PASS；`test_03_mutations_killed`（task-39936）：`Ran 1 test in 552.692s OK`（5/5 变异以 `"TS vs Auto divergence"` 击杀）
- 独立复审：`VERDICT: PASS`，`blocking_findings: 0`，`non_blocking_findings: 3`
