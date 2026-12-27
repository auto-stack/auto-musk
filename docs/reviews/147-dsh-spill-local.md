# PLAN-147 独立复审 · `@deepseek-ai/dsh-spill-local`（3/3，闭合 `packages/spill/` 3/3）

- **复审日期**：2026-12-27
- **被审提交**：`plan-147-dev` @ `87351c2`（首审 `VERDICT: FAIL`，`blocking_findings: 1`）→ `a0459a6`（定向复审 `VERDICT: PASS`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **最终结论**：`VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 6`）

## 阻塞问题修复验证（`87351c2..a0459a6`）

- 首审指出 `packages/spill/spill-local/src/index.at` 的 `create_local_spill_store` 未继承 `SpillStore` 原型且未注册 `ctx.spillStore` 服务。
- 提交 `a0459a6` 通过 `dsh_spill.index.js_spill_store_proto` 构造原型实例，并调用 `ctx.provide("spillStore", inst.share())`（与 `PLAN-140` `storage-json` 惯例一致）；`dsh_spill_local.spec.at` 的 `case_5` 改为通过 `ctx.get("spillStore")` 取得实例，直接验证注册生效。
- 修复后 `check-source 147` PASS（`manifests=397 vendor=9 symbols=10`），`compare 147` PASS（`vitest=39/39 auto_cases=5 traces=10 bin_sha256=a97077337ac1c75e`）。

## 审计摘要

1. **Diff 与保护**：`e5d8e8f..87351c2` 共 14 文件（`+2489`，零删除）；`tools/dsh/verify.py` 与 `upstream/dsh.lock` 纯新增，`PLAN-146` 完整无损；`a0459a6` 仅改 2 文件（`+9/-2`）。
2. **锁文件与映射**：6 个上游 blob SHA 全部与固定提交一致；`depends_on = ["010","022","027","086","093"]`；`scc_shared_targets = []`、`scc_deferred_sources = []`；3 份 `.toml` 映射（`6 + 3 + 1 = 10` 符号）完全一致。
3. **语义与纯度**：`store.at`、`cleanup.at`、`index.at` 覆盖路径分段编码、会话目录哈希、0700/0600 语义、`dsh-spill-[A-Za-z0-9]{6}` / `session-[0-9a-f]{12}` 严格匹配、POSIX 祖先/属主/模式校验、别名去重与 active 非可裁切覆盖、fiber disposer 异步等待。零 `.rs`、零 CRLF、零禁用 token，跨包导入全部走 `*.index.*` barrel。
4. **排除与变异**：`win32` `vitest_exclude_names` 逐字对应 3 条非管理员 `symlinkSync`（非 junction）测试（`39/3/42`）；5/5 变异锚点唯一且在 `87351c2` 全绿击杀（`a0459a6` 未改动 `store.at` / `cleanup.at`）。

## 非阻塞意见（6）

1. `packages/spill/spill-local/src/store.at:357-382`：`sl_vfs_mkdir`/`sl_vfs_write_file` 未校验目标/父节点 `kind == "dir"`。
2. `packages/spill/spill-local/src/store.at:530-536`：`is_errno` 按 `typeof message === "string"` + `code` 判断而非严格 `Error` 原型标记。
3. `packages/spill/spill-local/src/store.at:595-629`：`save_text_file` 省略了单线程内存 VFS 中不会触发的 `ENOENT` 竞态重试循环。
4. `packages/spill/spill-local/tests/dsh_spill_local.spec.at:388`：双端轨迹仅覆盖 `cleanupPeriodDays: 30`（未单列缺省与 `0`）。
5. `upstream/dsh.lock:4925-4934`：`expected_static_imports` 未列出上游 `index.ts:17` 的 `@deepseek-ai/dsh-brand`。
6. `packages/spill/spill-local/src/index.at:28-43`：包 barrel 导出 `sl_vfs_*` 测试接缝函数（沿用 `PLAN-140` 惯例）。
