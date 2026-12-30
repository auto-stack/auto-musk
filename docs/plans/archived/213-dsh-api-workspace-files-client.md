# PLAN-213 · `@deepseek-ai/dsh-api-workspace-files` 客户端变更订阅、资源提供者与入口（**第 2/2 片，整包闭合 9/9**）

> 状态：已完成并归档（2026-12-30） · 锚点 `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
> 实现提交：`b86b09b` · 复审：[reviews/213](../reviews/213-dsh-api-workspace-files-client.md)（Round 1 `PASS`，`blocking_findings: 0`） · 报告：[reports/213](../reports/213-dsh-api-workspace-files-client.md)
> 上游包：`@deepseek-ai/dsh-api-workspace-files`（Client 5 份源文件；闭合 `PLAN-212` 遗留 `scc_deferred_sources`，**整包闭合 9/9**）
> 号段约定：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-163~199` 物理隔离）

## 范围

- `packages/api/workspace-files/pac.at`（新增 `dsh_util_workspace_path`，同步更新 `verify.py` 中 `"212"` 的 `auto_pac_deps`）
- `packages/api/workspace-files/src/client/{types,remote,change_feed,provider,index}.at`
- 映射：`upstream/maps/packages/api/workspace-files/src/client/{types,remote,change-feed,provider,index}.toml`
- 探针：`tools/dsh/probes/dsh-api-workspace-files-client{,-types}.ts`
- Auto 规范：`packages/api/workspace-files/tests/dsh_api_workspace_files_client.spec.at`
- 单测：`tests/test_dsh_213_api_workspace_files_client.py`
- `scc_deferred_sources`：`[]`

## 验收契约

1. `python -B tools/dsh/verify.py check-source 212` 与 `check-source 213` 均 PASS。
2. `packages/api/workspace-files/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`。
3. 负向篡改（`source_blob`）被 `check-source` 拒绝。
4. 8 项唯一锚点变异全部被 `TS vs Auto divergence` 击杀。
5. `python -B tools/dsh/verify.py compare 213` PASS（4 份上游客户端 spec Vitest 全绿，4 用例 / 8 轨迹 Auto/TS 逐字节等价，TS 类型探针 PASS）。
6. 独立只读复审 `VERDICT: PASS`（`blocking_findings: 0`）。
7. `wt-guard.ps1` clean → `git rebase main` → `wt-guard.ps1` clean → `--ff-only` 合入 `main` 并清理 worktree/分支/空组目录，主干回放 `test_01`/`test_02`/`test_04` `3/3 OK`。
