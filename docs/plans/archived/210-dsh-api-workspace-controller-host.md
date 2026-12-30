# PLAN-210 · `@deepseek-ai/dsh-api-workspace-controller` 宿主控制器与目录选择器（**第 1/2 片，7/10 文件**）

> 状态：已完成并归档（2026-12-30） · 锚点 `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 上游包：`@deepseek-ai/dsh-api-workspace-controller`（Host 7 份源文件；余下 3 份 `src/client/{model,service,index}.ts` 交接 `PLAN-211`）
> 号段约定：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-176~199` 物理隔离）

## 范围

- `packages/api/workspace-controller/src/{types,default_workspace,default_directory,feed,commands,directory_picker,index}.at`
- 映射：`upstream/maps/packages/api/workspace-controller/src/{types,default-workspace,default-directory,feed,commands,directory-picker,index}.toml`
- 探针：`tools/dsh/probes/dsh-api-workspace-controller{,-types}.ts`
- Auto 规范：`packages/api/workspace-controller/tests/dsh_api_workspace_controller.spec.at`
- 单测：`tests/test_dsh_210_api_workspace_controller.py`
- `scc_deferred_sources`：`src/client/{model,service,index}.ts`（交接 `PLAN-211`）

## 验收契约

1. `python -B tools/dsh/verify.py check-source 210` PASS（manifest、7 份 Host 源 blob、symbol maps）。
2. `packages/api/workspace-controller/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`。
3. 负向篡改（`source_blob`）被 `check-source` 拒绝。
4. 8 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀。
5. `python -B tools/dsh/verify.py compare 210` PASS（3 份上游宿主 spec Vitest 全绿，4 用例 / 8 轨迹 Auto/TS 逐字节等价，TS 类型探针 PASS）。
6. 独立只读复审 `VERDICT: PASS`（`blocking_findings: 0`）。
7. `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
