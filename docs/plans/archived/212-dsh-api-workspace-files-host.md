# PLAN-212 · `@deepseek-ai/dsh-api-workspace-files` 宿主文件服务、搜索与变更流（第 1/2 片，Host 4/9 文件）

> 状态：已完成并归档（2026-12-30） · 锚点 `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 上游包：`@deepseek-ai/dsh-api-workspace-files`（Host 4 份源文件；余下 5 份 `src/client/*` 交接 `PLAN-213` 整包闭合 9/9）
> 号段约定：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-180~199` 物理隔离）

## 范围

- `packages/api/workspace-files/pac.at`
- `packages/api/workspace-files/src/{types,changes,search,index}.at`
- 映射：`upstream/maps/packages/api/workspace-files/src/{types,changes,search,index}.toml`
- 探针：`tools/dsh/probes/dsh-api-workspace-files{,-types}.ts`
- Auto 规范：`packages/api/workspace-files/tests/dsh_api_workspace_files.spec.at`
- 单测：`tests/test_dsh_212_api_workspace_files.py`
- `scc_deferred_sources`：5 份 `src/client/{change-feed,index,provider,remote,types}.ts`

## 验收契约

1. `python -B tools/dsh/verify.py check-source 212` PASS。
2. `packages/api/workspace-files/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`。
3. 负向篡改（`source_blob`）被 `check-source` 拒绝。
4. 8 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀。
5. `python -B tools/dsh/verify.py compare 212` PASS（10 份上游宿主 spec Vitest 全绿，4 用例 / 8 轨迹 Auto/TS 逐字节等价，TS 类型探针 PASS）。
6. 独立只读复审 `VERDICT: PASS`（`blocking_findings: 0`）。
7. `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
