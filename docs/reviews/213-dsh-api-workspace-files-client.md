# PLAN-213 独立复审记录 · `@deepseek-ai/dsh-api-workspace-files` 客户端（整包闭合 9/9）

- **审查对象**：`D:/autostack/.wt/musk-213/auto-musk` 分支 `plan-213-dev` 提交 `b86b09b553f3ff49ba1503a9054021a6b7e5f298`（基线 `31ea15d`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`D:/github/deepseek-harness`）
- **独立复审结论**：**`VERDICT: PASS`**（Round 1 一次通过）
- **`blocking_findings`**：`0`
- **`non_blocking_findings`**：`5`

## 审查证据

- `check-source 212`：`PASS`（`symbols=21`）；`check-source 213`：`PASS`（`symbols=13`）。
- `compare 213`：`PASS plan=213 vitest=68/68 auto_cases=4 traces=8 bin_sha256=018cea8b818c7cc5`。
- `tests.test_dsh_213_api_workspace_files_client`：`Ran 4 tests in 2169.797s, OK`（8/8 变异全部被 `"TS vs Auto divergence"` 顺序击杀）。
- 整包闭合：`packages/api/workspace-files/src/` 9/9 文件齐备，`leaves."213".scc_deferred_sources = []`。
- Blob 与映射：`upstream/dsh.lock`（`[leaves."213"]`）与 5 份 `upstream/maps/packages/api/workspace-files/src/client/{types,remote,change-feed,provider,index}.toml` 的所有 blob 哈希与冻结上游逐字一致；13 个映射符号均为 `rust_ffi = false`。
- 纯净度：零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`、零 `deps/` / `.am/` / 符号链接；`wt-guard.ps1` `clean`。
- TS 类型探针依据核实：`packages/api/workspace-files/package.json` 将 `./remote` 指向 `./lib/typert.remote-client.d.ts`（原始 RC 源码树缺失），且 `packages/client/resources/src/client/index.ts` 引入 `@deepseek-ai/dsh-client-ui-renderer/client`（`.tsx`），与 `PLAN-211` 约定一致。

## 非阻塞发现（5 项）

1. **`oa_return` / `oa_throw` 未取消挂起的 `oa_open`**（`src/client/change_feed.at:328-373` vs `change-feed.ts:206-209`）：若后继 `SessionFeed` 在前驱 `after` 结算前被释放，`oa_open` 仍会调用 `remote.workspaceFiles.changes(...)`；真实 `RemoteStream` 下 `signal.aborted` 已为 `true`，影响极低。
2. **`cf_edit_of` 使用自有属性查找而非 JS `in`**（`src/client/change_feed.at:93-105` vs `change-feed.ts:217-219`）：线上 JSON 帧为普通对象，实测等价；`sessions`/`closing` 保持自有属性查询。
3. **`after_ready` / `after_notice` 中 `stat()` 同步抛错跳过 `pr_finish` / 释放**（`src/client/provider.at:215-225,274-278` vs `provider.ts:59-103`）：上游注明 Remote `stat` 不 reject，影响极低。
4. **`effect_dispose` 中 `release()` 同步抛错不会转为 rejected Promise**（`src/client/index.at:54-60` vs `index.ts:31-34`）：正常释放器不抛错。
5. **跨语言探针覆盖小缺口（无作弊或空转断言）**：`case_2` 未断言 `opts.ended()` 错误消息；`case_3` 未断言 `details.address` / `error.message` 以及 `ready === false` 回退 `stat()` / 中途 abort；`case_1` 未覆盖未知帧类型抛错关闭共享订阅者（均已被上游 Vitest 68/68 与逐行审查覆盖）。

## 核验通过要点

- `types.at`（3 类型）与 `remote.at`（5 类型）完整对应上游。
- `change_feed.at`：`cf_key_of`（`\\`→`/`）、`cf_edit_of`、`cf_pair_key`（`JSON.stringify([sessionId, path])` 防原型键冲突）、预中止信号不建流、`addEventListener('abort', leave, { once: true })` 与 `removeEventListener`、幂等 `dispose`、排队与 `bind` 过滤、`ready` ack 与重连后 `refresh`、未知帧抛错关闭、`feed_on_close`/`clear_closing` 引用身份校验、`settle()`、`cf_session_pump_next` 同步 catch 与 `JsVal` 安全性均逐行对齐。
- `provider.at`：复用 `dsh_util_workspace_path.index.parse_file_address_js`，错误码/消息/`details.address`、`ready === false` 回退、`aborted()` 检查、`bind(absolutePath)`、失败 restat 清空 `current`、重复 `version`/`absent` 去重与 `return`/`throw`/`on_err` 清理对齐。
- `index.at`：重导出 `WorkspaceFileParams`、`client_inject()` 返回 `['resources', 'remote', 'remote.workspaceFiles']`、`apply(ctx)` 注册 `ctx.effect(..., 'workspace-files: file resource provider')` 并在释放时调用 `release()` 与 `changes.settle()`。
