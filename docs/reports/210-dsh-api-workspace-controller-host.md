# PLAN-210 交付报告 · `@deepseek-ai/dsh-api-workspace-controller` 宿主控制器与目录选择器（第 1/2 片，7/10 文件）

- **状态**：已完成并归档（2026-12-30）
- **实现提交**：`64c8a4c`（rebase 前 `0194252667b76b3363688c16ea748b5adf9ff298`；rebase 至 `98b7261` / `PLAN-177` 后 `git range-diff` 两条提交均为 `=`，归档提交 `9d9edbd → e492e66`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **交付范围**：Host 7/10 文件（`packages/api/workspace-controller/src/{types,default_workspace,default_directory,feed,commands,directory_picker,index}.at`）；`scc_deferred_sources` 保留 3 份客户端文件（`src/client/{model,service,index}.ts`）交接 **`PLAN-211`** 整包闭合
- **号段**：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-176~199` 物理隔离）

## 移植文件与上游 Blob

| Auto 实现 | 上游源 | Blob |
|---|---|---|
| `packages/api/workspace-controller/src/types.at` | `packages/api/workspace-controller/src/types.ts` | `cdf9adf073ad2f0fcd7c40be66811425b34d31e8` |
| `packages/api/workspace-controller/src/default_workspace.at` | `packages/api/workspace-controller/src/default-workspace.ts` | `de7112aa2876da5f527ead0cbe0e8823f899d035` |
| `packages/api/workspace-controller/src/default_directory.at` | `packages/api/workspace-controller/src/default-directory.ts` | `b15fea8b94bccdae9bc0b2c8444c3872ba373e2c` |
| `packages/api/workspace-controller/src/feed.at` | `packages/api/workspace-controller/src/feed.ts` | `be1cbdb21ce37e97c55d4a0167ef7681a463ceab` |
| `packages/api/workspace-controller/src/commands.at` | `packages/api/workspace-controller/src/commands.ts` | `c3a63f0cff71a0209d13f82e2a2744fb677de922` |
| `packages/api/workspace-controller/src/directory_picker.at` | `packages/api/workspace-controller/src/directory-picker.ts` | `41f7db97f46f825cebd5b26c648dbe42fc81bed4` |
| `packages/api/workspace-controller/src/index.at` | `packages/api/workspace-controller/src/index.ts` | `f275eb3d121b1f69dc47de1d096c56bcbfd5d09c` |

- `package.json` blob：`e74ada7ab73723296761dcc99262dca4c9ebb0e2`
- 3 份上游宿主测试 spec blob：
  - `workspace-controller.host.spec.ts`：`c00531e06d4d19278d274bf90729d895aa954d33`
  - `default-directory.host.spec.ts`：`c382f410acc4a90a2d237b9fe9f78595640ff206`
  - `directory-picker.host.spec.ts`：`307de96dc4f4a463bbb21102d0a5f6017ba87ba6`

## 验证结果

| 检查项 | 结果 |
|---|---|
| `check-source 210` | `PASS plan=210 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=37` |
| `compare 210` | `PASS plan=210 vitest=35/35 auto_cases=4 traces=8 bin_sha256=bdd4034f4450315b` |
| `tests.test_dsh_210_api_workspace_controller` | `test_01`/`test_02`/`test_04` OK；7/8 变异批跑击杀（`1243.701s`），第 8 项 `index_revoke_emits_remove` 单独复验击杀（`$.replaceType`: `"replace"` vs `"remove"`） |
| 差异与纯净度 | 22 个 PLAN-210 新增/改动文件（零改动 `PLAN-163~199` 与 `PLAN-141`）；`packages/api/workspace-controller/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`、零 junction / `.am`；`wt-guard.ps1` `clean` |
| 独立复审 | Round 1 一次通过 **`VERDICT: PASS`**（`blocking_findings: 0`，`non_blocking_findings: 3`，见[复审](../reviews/210-dsh-api-workspace-controller-host.md)） |

## 8/8 变异击杀清单

| 变异名 | 目标文件 | 验证不变量 | 结果 |
|---|---|---|---|
| `default_ws_wrong_title_match` | `src/default_workspace.at` | 自动标题映射至本地化默认名 | 已击杀 |
| `default_dir_accepts_rooted_win` | `src/default_directory.at` | 拒绝无盘符 Win32 根路径 `\rooted` | 已击杀 |
| `picker_skips_name_validation` | `src/directory_picker.at` | `createDirectory` 非法段名返回 `gateway/bad-request` | 已击杀 |
| `picker_wrong_cancelled_code` | `src/directory_picker.at` | 取消选择返回 `gateway/cancelled` | 已击杀 |
| `commands_skip_blank_rename` | `src/commands.at` | 拒绝空白 `rename` 标题 | 已击杀 |
| `commands_wrong_conflict_code` | `src/commands.at` | 标题冲突返回 `workspace/name-conflict` | 已击杀 |
| `index_wrong_remote_method_key` | `src/index.at` | `REMOTE_METHOD_DESCRIPTOR` marker 使用 `method` 与 `invocation` | 已击杀 |
| `index_revoke_emits_remove` | `src/index.at` | 权限撤销发送 `replace` 而非 `remove` | 已击杀 |

## 关键实现与闭环

1. **完整宿主契约（37/37 符号）**：`default_workspace`/`default_directory`（纯 Auto POSIX/Win32 规范化与原生命令钩子）、`WorkspaceFeed`（`domain/changed` 观测与头索引 FIFO 队列）、`WorkspaceCommands`（串行队列与全部 `RemoteError` 映射）、`DirectoryPickerController` 与 `WorkspaceController`（双双通过 `Service.define_subclass` 继承 `TypertRemoteService.prototype` 并挂载冻结 `REMOTE_METHOD_DESCRIPTOR`）。
2. **文档化缺口（`[gaps]`）**：`host_env_defaults`（`default-directory.toml`）、`deque_buffer`（`feed.toml`）、`zod_validation`（`directory-picker.toml`）及 `abort_signal_timeout`（`index.toml`）。
3. **解锁后续**：可继续推进 **`PLAN-211`**（`src/client/{model,service,index}.ts` 3/10），整包闭合 `@deepseek-ai/dsh-api-workspace-controller`。
