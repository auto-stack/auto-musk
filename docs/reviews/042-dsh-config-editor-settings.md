---
plan: PLAN-042
plan_id: PLAN-042
plan_revision: 2
stage: review
task_id: T-06
commit: 21a230e928e480d308588ae9b31e491dfd896269
reviewed_commit: 21a230e928e480d308588ae9b31e491dfd896269
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
non_blocking_findings: 2
reviewer: Independent Reviewer (c0f0b206-1267-4dd2-b422-ee6d9bc825ee)
reviewed_at: 2026-12-18
---

# PLAN-042 独立复审报告 · R3-B Config-Editor 与 Settings 收口（`config-editor` + `settings` 4/4）

> **复审结论**：**`outcome: pass`**（首轮独立只读复审于提交 `21a230e928e480d308588ae9b31e491dfd896269` 一次通过：**`blocking_findings: 0`**，**`non_blocking_findings: 2`**）。

- **Plan**：[042-dsh-config-editor-settings.md](../plans/archived/042-dsh-config-editor-settings.md)
- **Worktree**：`D:/autostack/.wt/musk-042/auto-musk`（分支 `plan-042-dev`）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：`@deepseek-ai/dsh-config-editor`（`src/index.ts`, 146L）与 `@deepseek-ai/dsh-settings` 剩余 3 份源文件（`src/{types,schema,index}.ts`）全部收敛（`scc_deferred_sources = []`），对应 4 份 Vitest 规格（`37/37` 通过、`0` 跳过；`redact.spec.ts` 9 项已由 PLAN-023 独立签收）。

---

## 1. 复审核查要点

1. **Git 基线与工作树洁净**：
   - 复审基线 `21a230e928e480d308588ae9b31e491dfd896269`（22 files changed），复审前后 `git status --short` 均为空；`pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-042/auto-musk` 输出 `clean`。
   - [`upstream/dsh.lock`](../../upstream/dsh.lock) `[leaves."042"]`（主入口 `packages/settings/settings/src/index.ts` + 3 条 `scc_peer_sources`、`scc_deferred_sources = []`）与 4 份 TOML 映射（共 `19` 符号、`rust_ffi = false`）一致。
2. **源码 1:1 语义与关键优化核验**：
   - [`packages/boot/config-editor/src/index.at`](../../packages/boot/config-editor/src/index.at)：`ConfigEditor` 服务（`documentPath`/`entries`/`configuration`/`edit`）、`with_file_lock` + `hmr.runExclusive`、注释保留 YAML 序列编辑与 `!!js` 往返、`lastPatchesJson` 幂等跳过 `ce_reconcile` 并在失败回滚时恢复 `before` 文档与 `before_patches_json`、`ce_commit_edit` 浅拷贝 `loaded` 6 项字段后替换 `patches`。
   - [`packages/settings/settings/src/{types,schema,index}.at`](../../packages/settings/settings/src/index.at)：`SettingsNamespace`/`SettingsSecretView`/`SettingsNamespaceView`/`SettingsPathOpView`/`SettingsDescribeValue`、`plain_config`（`volatile_get`）/`volatile_form`/`project_form`/`is_volatile_path`/`schema_to_json_val`（复用 `Schema.raw` `uid`）、`SettingsConflictError`、`apply_path_edit`/`clone_json_shaped`/`merge_layers`/`SettingsForms`（`prepareDocument`/`configure`/disposer/`describe`（`redactSecrets` 门控）/`update`/`replace`/`mutate`/`importLegacyDocument`）、`sf_cached_schema_meta`、`sf_sync_revisions` 与 `sf_write` 重载合并。
   - **共享路径扩展 soundness**：[`packages/boot/app-boot/src/profile_resolution_legacy_links.at`](../../packages/boot/app-boot/src/profile_resolution_legacy_links.at) 的 `_vfs_symlink_count` 在全部 `VFS_SYMLINK` 增删改路径（`vfs_set_slot`/`reset_resolution_vfs`/`vfs_rm`/`vfs_unlink`/`vfs_rename`）严格维护，`vfs_realpath_js` 与 `try_realpath_silent` 零符号链接快路径保留原有异常语义；[`vendor/cordis/src/utils.at`](../../vendor/cordis/src/utils.at) 的 `get_traceable` 与 `proxy_get` 保持完整代理、原型链与访问器语义；[`vendor/include/src/index.at`](../../vendor/include/src/index.at) 补齐 `&anchor`/`*alias` 与 YAML flow 解析。
3. **纯 Auto 与禁止项扫描**：
   - `packages/boot/config-editor/` 与 `packages/settings/settings/` 下 0 `.rs`、0 `use.rs`、0 `extern "C"`；跨包 `use` 严格经由 `<dep>.index.*` 桶；`tools/dsh/`、`tests/`、`vendor/`、`packages/` 中 0 处 `A2X_RT_BUDGET` / `RUST_MIN_STACK` / `/STACK:` 绕过。

---

## 2. 复审实测结果（于提交 `21a230e` 基线）

- `python -B tools/dsh/verify.py check-source 042 --repo D:/github/deepseek-harness`：PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=19`）。
- `python -B tools/dsh/verify.py compare 042 --repo D:/github/deepseek-harness`：PASS（`vitest=37/37`, `vitest_pending=0`, `exits.type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `proof.engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=5fd88701f3c6c6be`）。
- `python -B -m unittest tests/test_dsh_042_config_editor_settings.py -v`：`Ran 4 tests in 786.165s — OK`。
- 跨期回归：`compare 023`（`9/9` + `5` traces）、`compare 027`（`skip(probe)` + `8` traces）、`compare 032`（`11/11` + `8` traces）、`compare 041`（`250/250` + `8` traces）与 `tests/test_dsh_011_verify_contract.py`（`Ran 4 tests in 145.502s — OK`）全部通过。

---

## 3. 非阻塞记录（`non_blocking_findings: 2`）

1. `packages/boot/config-editor/src/index.at:915`（`ce_patch_document`）：新增 patch 项时若 `entry.options.name` 为 `undefined`，`added.set_str("name", raw_name)` 会将其序列化为 `name: null`，而上游 `document.createNode({ id, name, config })` 省略未定义字段（仅当 `raw_name.tag() != JS_UNDEFINED` 写入可完全消除差异，当前 Profile entry 均含 `name` 不影响行为）。
2. `packages/boot/config-editor/src/index.at:898`（`ce_patch_document` 还原分支）：`deep_equal(next, inherited, true)` 还原时按 `match_indices.get(di)`（含 `name` 匹配）清理条目，上游按 `id` 与非 `insert` 匹配；因 `ConfigEditor.entries()` 已保证同级 `id` 唯一，实际行为等价。
