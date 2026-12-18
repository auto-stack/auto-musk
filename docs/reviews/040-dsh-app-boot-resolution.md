---
plan: PLAN-040
plan_id: PLAN-040
plan_revision: 1
stage: review
task_id: T-06
commit: 8cbf0a5d475ae6a178eab2faab82c9d5e97ca272
reviewed_commit: 8cbf0a5d475ae6a178eab2faab82c9d5e97ca272
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
non_blocking_findings: 2
reviewer: Independent Reviewer (0b39f61a-c007-4ea0-b9b2-29dae25b2ec1)
reviewed_at: 2026-12-18
---

# PLAN-040 独立复审报告 · R3-B App-Boot Profile 解析、包元信息与兼容预检（`profile-resolution/*`, `package-meta`, `compatibility-preflight`）

> **复审结论**：**`outcome: pass`**（首轮独立复审于提交 `8cbf0a5d475ae6a178eab2faab82c9d5e97ca272` **一次性通过**，`blocking_findings: 0`，`non_blocking_findings: 2`）。

- **Plan**：[040-dsh-app-boot-resolution.md](../plans/archived/040-dsh-app-boot-resolution.md)
- **Worktree**：`D:/autostack/.wt/musk-040/auto-musk`（分支 `plan-040-dev`）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：5 份无环源文件（1,504 行 TS，不含属于 SCC 的 `profile-resolution/service.ts`）与 4 份对应 Vitest 规格（合计 `368` 项，Win32 非提权基线 `363` 通过 + `5` 受控跳过）。

---

## 1. 复审核查要点

1. **Git 基线与工作树洁净**：
   - `HEAD` 为 `8cbf0a5d475ae6a178eab2faab82c9d5e97ca272`（19 files changed, `6472 insertions(+), 3 deletions(-)`），`git status --short` 为空，`pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-040/auto-musk` 输出 `clean`。
   - `upstream/dsh.lock`（`[leaves."040"]` + 4 条 `scc_peer_sources`）与 5 份 TOML 映射（`rust_ffi = false`）一致；`profile-resolution/service.ts` 因运行期导入 `../profile.ts` 归入 `PLAN-041`，确保 `PLAN-040` `scc_deferred_sources = []`。
2. **源码等价性与边界验证**：
   - [`profile_resolution_legacy_links.at`](../../packages/boot/app-boot/src/profile_resolution_legacy_links.at)：`real_module_directory` / `real_module_file` 与纯 Auto VFS（含 `_vfs_byte_lens` 应对 A2R `LIST_MAX_ELEMS = 65536` 与 `vfs_stat` 竞态测试钩子）行为准确。
   - [`profile_resolution_resolver.at`](../../packages/boot/app-boot/src/profile_resolution_resolver.at)：`bare_package_name`、`router_route_local_package`（确认先验 `layer.kind == "profile"` 再读取 `active`）、`router_route_linked`、`router_route_scoped`、`router_replace`、`moved_dirs_*`、`adapt_esm_resolve`、`cjs_wrapped_resolve`、`throw_with_importer` 及 `throw_without_cjs_anchor` 与上游 RC5 一致。
   - [`profile_resolution_worker_bootstrap.at`](../../packages/boot/app-boot/src/profile_resolution_worker_bootstrap.at)：按 `WORKER_RESOLUTION_KEY` 读取并安装拦截。
   - [`package_meta.at`](../../packages/boot/app-boot/src/package_meta.at)：`resolve_plugin_resource`（兼容 v1/v2 `ModuleLoader`）、`dictionaries_of`（`LANGUAGE_ID` 正则、大小写重名拒绝、英文同目录校验）、`icon_of`（相对路径、清单/包目录边界、五种 MIME Allowlist、`256 KiB` 体积与竞态检查）与 `read_plugin_meta`。
   - [`compatibility_preflight.at`](../../packages/boot/app-boot/src/compatibility_preflight.at)：`manifest_of`（`cordis:`、`#` 别名、`pluginPackages`、`cjs_node_module_paths`、`vfs_realpath_js` 错误分类与 `try/catch` 外返回）、`prepare_profile_entries` 与 `prepare_profile_patches`（组与 `cordis:include` 递归、环路与 `initial` 回退、`apply_entry_patches` 整合及 stderr 诊断）。
3. **纯 Auto 与桶纯净**：
   - `packages/boot/app-boot` 下无 `.rs` 文件、无 `use.rs` 与 `extern "C"`；跨包 `use` 均严格通过 `.index.*` 桶；`compare-receipt.json` 显示 `proof.engine = "a2r"`、`a2r_dispatches = 1`、`legacy_dispatches = 0`。
4. **Vitest 控制跳过与 Auto VFS 补验**：
   - 冻结 RC Vitest 共 `368` 项（Win32 实测 `363` 通过 + `5` 受控跳过：4 项 `vitest_exclude_names` 非提权文件符号链接 `EPERM` + 1 项 `package-meta.spec.ts` NTFS 大小写无关自跳过）。
   - Auto VFS 用例 [`app_boot_resolution.spec.at`](../../packages/boot/app-boot/tests/app_boot_resolution.spec.at) 直接补齐执行了循环文件符号链接拒载（`loop-pkg` `ELOOP`）与大小写重名语言包拒载（`dup-pkg` `duplicates locale en`）。

---

## 2. 独立复审员实测输出

- `python -B tools/dsh/verify.py check-source 040 --repo D:/github/deepseek-harness`（exit 0，20s）：
  `check-source PASS plan=040 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=11`
- `python -B tools/dsh/verify.py compare 040 --repo D:/github/deepseek-harness`（exit 0，2m43s）：
  `compare PASS plan=040 vitest=363/363 auto_cases=4 traces=8 bin_sha256=b5feb1a7050fce58`（`vitest_total_count = 368`、`vitest_pending_count = 5`、`exits.type_probe = 0`、`trace_steps_compared = 8`、`first_diff = null`、`proof.engine = "a2r"`、`proof.legacy_dispatches = 0`）。
- 另由开发基线实测通过：`python -B -m unittest tests/test_dsh_040_app_boot_resolution.py -v`（`Ran 4 tests in 895.549s — OK`，含 4 项语义变异与正反 `tsc` 探针）及 V-05 回归（`compare 010`/`027`/`030`/`032`/`038`/`039` 与 `tests/test_dsh_011_verify_contract.py` `4/4 OK`）。

---

## 3. 非阻塞记录（`non_blocking_findings: 2`）

1. `profile_resolution_legacy_links.at:556-562,921-924` vs `package_meta.at:300-309`：`vfs_write_text` 对超过 `LIST_MAX_ELEMS`（`65536`）的文本文件仅记录 `_vfs_byte_lens` 而将 `_vfs_bytes` 置为 `undefined`。超过 `262144` 字节的图标会被 `vfs_stat` 与 `vfs_read_byte_len` 先拦截；若在 VFS 中以 `vfs_write_text` 写入长度位于 `(65536, 262144]` 的纯文本图标（如超大文本 `.svg`），`vfs_read_bytes` 将返回空列表（正常二进制图标可经 `vfs_write_bytes` 写入，且现有 1..65536 范围受支持）。
2. `compatibility_preflight.at:391-418`：`included_conflicts_of` 在两条正常返回路径（L412、L418）清除 `includes[filename] = false`，未使用包裹 `try/catch` 的 unwind 清理；当前因 `denial_for_row` 已捕获校验错误且 `includes` 为单次调用局部映射而安全。
