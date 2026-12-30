# PLAN-212 独立复审报告 · `@deepseek-ai/dsh-api-workspace-files` 宿主文件服务、搜索与变更流（第 1/2 片，Host 4/9 文件）

- **最终裁决**：`VERDICT: PASS`（Round 2 通过）
- **阻塞项**：`0`（Round 1 `3` 项已全部修复并通过 Round 2 核验）
- **非阻塞项**：`9`（Round 1 `11` 项，其中 NB#2/#10 已修复、NB#1 部分修复）
- **复审对象**：`plan-212-dev @ f748e62f4cf63b44a9f458305c1143360ee801da`（基于 `f97aec0da4e8349056ff33a6b039511c6e1e8db1`）
- **复审代理**：`1589685a-696f-4a43-ab1f-a746a17ccfbf`（只读 `self` 子代理）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）

## Round 1 阻塞项与修复闭环

1. **`search.at:519,525`**（对照 `search.ts:63-66`）：`on_timeout` 回调误传 `timeout_sig`（无 `.signal` 属性），导致超时无法中止搜索 → 改为传入 `timeout_ctl.share()`，并在双端探针 `case_4` 补齐 `search_workspace` 超时断言（`timeoutCode: "workspace-file/search-failed"`）。Round 2 核验：**FIXED**。
2. **`changes.at:519-521`**（对照 `changes.ts:81-91`）：`after_init_stat` 捕获 `fs.watch` 同步抛错后误传旧 `args` 丢失错误对象 → 改为构造单元素 `earr` 传递 `err`。Round 2 核验：**FIXED**。
3. **`search.at:605-607`**（对照 `search.ts:103-107`）：`search_workspace` 捕获 `spawn_ripgrep` 同步抛错后误传空列表丢失 `cause` → 改为构造单元素 `earr` 传递 `err`。Round 2 核验：**FIXED**。

同时顺手修复：
- **NB#1（部分）**（`changes.at:409-412,626-632`）：`release_follower` 改为从 `combined` 移除 `cancel` 监听器。
- **NB#2**（`index.at:692`）：`lookup_finish` 改为 `is_nullable(wroot.share())`，对齐上游 `??`。
- **NB#10**（`changes.at:381-392`）：`effect_dispose` 迭代前先快照 `followers`。

## 验证回执

- `check-source 212`：`PASS plan=212 commit=9c2670d3bce5275e0d1610272958121af87787bb manifests=397 vendor=9 symbols=21`（`f97aec0`）
- `compare 212`：`PASS plan=212 vitest=179/179 auto_cases=4 traces=8 bin_sha256=5d1cbc7cc15c986d`（`f748e62`；含 8 条 `win32` pending：3 条上游 `search-rg.spec.ts` `skipIf` + 5 条 `EPERM` symlink 排除）
- `tests.test_dsh_212_api_workspace_files`：`test_01`/`test_02`/`test_04` OK；8/8 变异均被 `"TS vs Auto divergence"` 顺序击杀
- 纯净度与 `wt-guard.ps1`：`PURITY_OK` / `clean`

## 遗留非阻塞项（9）

1. `changes.at`（`cf_combine_signals`）：`outer` 上的 `relay_abort` 监听器在 follower 关闭时未主动解绑。
2. `index.at:775,786`：`read` 在 `wf_is_safe_int` 校验后仍调 `.as_int()`（未像 `readBytes` 一样全程 `wf_to_f64()`）。
3. `index.at:1317-1333`：`workspaceFileScope` lookup 在 `WorkspaceFiles.create` 中一次性注册，而非包裹于 `ctx.inject(['sessions', 'typert'], ...)`。
4. `index.at:315-336`：`wf_utf8_bytes_to_str` 未校验过长编码、代理对或截断的 `%XX` 序列。
5. `index.at:444-524`：`wf_dirname` / `wf_resolve_relative` 未单独处理 Windows UNC 根（`\\server\share\...`）。
6. `search.at:259-269`：`entries` 使用普通 JS 对象而非 `Map`（对 `__proto__` 文件名存在键名风险）。
7. `changes.at:90-98`：`cf_err_msg` 对非字符串/非对象错误返回 `""` 而非 `String(failure)`。
8. `changes.at:288-307`：`cf_drain` 跳过不相关 `targetKey` 事件时采用递归而非循环。
9. `search.at:318-323,425` 与 `changes.at:430,637`：`sr_exit_str` 将 `undefined` 格式化为 `"null"`；`read_ripgrep_lines` / `fs.resolve` 同步抛错未转为 rejected promise。
