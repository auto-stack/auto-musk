# PLAN-209 · `@deepseek-ai/dsh-api-job-controller` 后台任务远程控制器与客户端状态服务（**整包闭合 8/8**）

> 状态：已完成并归档（2026-12-30） · 锚点 `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 上游包：`@deepseek-ai/dsh-api-job-controller`（全量 8 份源文件；`scc_deferred_sources = []`）
> 号段约定：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-173~199` 物理隔离）

## 范围

- `packages/api/job-controller/src/{types,wake,rows,observe,index,client/model,client/service,client/index}.at`
- 映射：`upstream/maps/packages/api/job-controller/src/{types,wake,rows,observe,index,client/model,client/service,client/index}.toml`
- 探针：`tools/dsh/probes/dsh-api-job-controller{,-types}.ts`
- Auto 规范：`packages/api/job-controller/tests/dsh_api_job_controller.spec.at`
- 单测：`tests/test_dsh_209_api_job_controller.py`
- `scc_deferred_sources`：`[]`

## 验收契约

1. `python -B tools/dsh/verify.py check-source 209` PASS（manifest、8 份源 blob、symbol maps）。
2. `packages/api/job-controller/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`。
3. 负向篡改（`source_blob`）被 `check-source` 拒绝。
4. 8 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀。
5. `python -B tools/dsh/verify.py compare 209` PASS（5 份上游 spec `54/54` Vitest，4 个用例 / 8 条 Auto/TS 轨迹逐字节等价，严格 TS 类型探针 PASS）。
6. 独立只读复审 `VERDICT: PASS`（`blocking_findings: 0`）。
7. `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
