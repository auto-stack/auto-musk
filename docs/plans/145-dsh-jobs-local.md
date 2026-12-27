# PLAN-145 · `@deepseek-ai/dsh-jobs-local` 进程内后台任务注册表（**4/4 完整包，闭合 `packages/jobs/` 3/3**）

- **状态**：实施中（2026-12-27）
- **基线提交**：`348794d`（`main`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **前置计划**：`010`, `022`, `027`, `043`, `049`, `052`, `056`, `086`, `089`

## 目标

完整移植 `@deepseek-ai/dsh-jobs-local`（全部 4/4 文件：`src/ring.ts`、`src/events.ts`、`src/pump.ts`、`src/index.ts`），闭合 `packages/jobs/` 全部 3/3 包（`dsh-jobs`、`dsh-tool-jobs`、`dsh-jobs-local`）。

## 范围

1. **包清单与纯 Auto 实现（零 `.rs`，零原生绑定）**：
   - `packages/jobs/jobs-local/pac.at`
   - `packages/jobs/jobs-local/src/ring.at`（镜像 `src/ring.ts`, blob `fb4bcb3c5b05f7afb34a3dbed838ea81ef1a35f4`）
   - `packages/jobs/jobs-local/src/events.at`（镜像 `src/events.ts`, blob `8c13e4dd9c9498ed08c2a6a61f833db7f6405319`）
   - `packages/jobs/jobs-local/src/pump.at`（镜像 `src/pump.ts`, blob `4cd98e0dea2ed182ad9af515f125a6159ad6f574`）
   - `packages/jobs/jobs-local/src/index.at`（镜像 `src/index.ts`, blob `378aaf0c0827be55778c147c6c607142bbea568b`）
2. **来源映射与锁文件**：
   - `upstream/maps/packages/jobs/jobs-local/src/{ring,events,pump,index}.toml`
   - `upstream/dsh.lock`：`[leaves."145"]`（`scc_shared_targets = []`，`scc_deferred_sources = []`，3 条 `scc_peer_sources`）
3. **验证与变异测试**：
   - `tools/dsh/verify.py`：`PLAN_SPECS["145"]`（覆盖全部 5 个上游 Vitest 文件）
   - `tools/dsh/probes/dsh-jobs-local{,-types}.ts`
   - `packages/jobs/jobs-local/tests/dsh_jobs_local.spec.at`
   - `tests/test_dsh_145_jobs_local.py`（5 项语义变异）

## 验收标准

- `check-source 145` PASS（无未映射符号、无非 barrel 跨包引用、零 `.rs`、零 CRLF）
- `compare 145` PASS（5 个上游 Vitest 文件全绿，TS 与 Auto trace 零差异）
- `tests/test_dsh_145_jobs_local.py` 全绿（4/4 OK，5/5 变异以 `"TS vs Auto divergence"` 击杀）
- 独立只读复审 `VERDICT: PASS`（`blocking_findings: 0`）
