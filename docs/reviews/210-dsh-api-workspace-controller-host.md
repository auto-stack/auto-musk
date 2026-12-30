# PLAN-210 独立复审报告 · `@deepseek-ai/dsh-api-workspace-controller` 宿主控制器与目录选择器（第 1/2 片，7/10 文件）

- **最终裁决**：`VERDICT: PASS`（Round 1 一次通过）
- **阻塞项**：`0`
- **非阻塞项**：`3`
- **复审对象**：`plan-210-dev @ 0194252667b76b3363688c16ea748b5adf9ff298`
- **复审代理**：`0d0c2947-e986-4018-8129-f600fba43679`（只读 `self` 子代理）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）

## 逐文件核验摘要

- **`types.at`**：再导出 `WorkspaceId`、`SessionActivity*` 并完整封装其余 21 项导出类型，与 `types.toml` 完全对齐。
- **`default_workspace.at`**：`DEFAULT_WORKSPACE_DIRECTORY = "default-workspace"` 与 `workspace_display_title` 与上游 1:1 一致。
- **`default_directory.at`**：POSIX / Win32 路径解析（含 UNC `\\server\share\Documents`、无盘符根 `\rooted`/`/rooted`、驱动器相对 `C:relative`、尾部斜杠及 `.`/`..`）与 Node `node:path` 逐项核对一致；`validate_documents_directory` 与 `default_workspace_directory` 的取消、平台分派、XDG home 回退、空输出与 `'hidden'` 参数完全等价。
- **`feed.at`**：`workspace_view` / `wf_changed_workspace_view` 深拷贝 `sessionIds` 并经 schema 校验；`wf_changed` 过滤 `domain === "workspace"`、`table === ""` / `"workspaces"` 与差异帧；`WorkspaceFollower` 头索引队列、`promise_with_resolvers()`、`{ once: true }` `abort` 监听清理、`return()` 及 `ctx.effect` 清理均一致。
- **`commands.at`**：`wc_enqueue` 串行化 `create`/`rename`/`delete` 并吞吐尾链异常；`create` 透传 `remote_error_of`；`rename` 同步拒绝空白标题与冲突检测；`delete`/`insertBefore`/`insertSessionBefore`/`archiveSession`/`pinSession`/`unarchiveSession`/`unpinSession` 错误码与详情对齐。
- **`directory_picker.at`**：`Service.define_subclass` 继承 `TypertRemoteService.prototype`、冻结 `REMOTE_METHOD_DESCRIPTOR`（`pick`/`list`/`createDirectory`）、纯 Auto 载荷校验与错误投影（`directory-picker/*` / `gateway/cancelled` / `gateway/internal`）完全一致。
- **`index.at`**：`Service.define_subclass` 继承 `TypertRemoteService.prototype`、冻结 11 项 `REMOTE_METHOD_DESCRIPTOR`（`follow` 含 `mode: "stream"`）、`inject`、`Config` schema、资源注册、`ctx.plugin(DirectoryPickerController)`、`initializeDefault` 组合信号清理与 `follow` 权限过滤（撤销时发送 `replace` 而非 `remove`、抑制未投递 `remove`）均一致。
- **元数据、纯净度与变异**：7 份映射、`dsh.lock`（含 6 `scc_peer_sources` 与 3 `scc_deferred_sources`）、`verify.py`（仅新增 `"210"` 70 行，零改动 `"141"`）、零 `.rs`/CRLF/禁用 token/junction/并行计划改动；8/8 变异均针对真实不变量并被 `"TS vs Auto divergence"` 击杀。

## 验证回执（`0194252`）

- `check-source 210`：`PASS plan=210 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=37`
- `compare 210`：`PASS plan=210 vitest=35/35 auto_cases=4 traces=8 bin_sha256=bdd4034f4450315b`
- `tests.test_dsh_210_api_workspace_controller`：`test_01`/`test_02`/`test_04` OK + 7/8 批跑击杀（`1243.701s`），第 8 项替换为 `index_revoke_emits_remove` 并单独复验被 `"TS vs Auto divergence"` 击杀（`$.replaceType`: `"replace"` vs `"remove"`）。

## 非阻塞发现（3）

1. `packages/api/workspace-controller/src/commands.at:467-474,496-503`（`unarchiveSession`/`unpinSession`）：未用 `try/catch` 包裹同步抛出；因 `dsh-workspace` 实现为 `async`，影响极低。
2. `packages/api/workspace-controller/src/commands.at:89-103`（`wc_err_msg`）与 `directory_picker.at:123-137`（`dp_err_msg`）：对普通对象的字符串 `.message` 取值并回退 `js_json_stringify`，不同于 JS `error instanceof Error ? error.message : String(error)`。
3. `packages/api/workspace-controller/src/index.at:303`（`csig_timeout`）：以字符串 `"TimeoutError"` 触发超时中止（已登记于 `index.toml` `[gaps]`）；`commands.at` 若干内部状态将 `reg` 存于键名 `"ctx"`（纯命名风格）。
