---
plan_id: PLAN-041
status: in_progress
feature_name: R3-B App-Boot Profile, Service, Config-Schema Collect & Entry Index
author: [Antigravity]
created_at: 2026-12-18
updated_at: 2026-12-18
plan_revision: 1
current_step: 1
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-041 · R3-B App-Boot 收口（`profile*`、`profile-resolution/service`、`config-schema/{collect,index}` 与入口桶 `index`）

## 0. 变更摘要

R3-B 第九片（`@deepseek-ai/dsh-app-boot` 完整收口片，闭合全包 22/22 文件），按冻结基线 `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）以纯 Auto 原生交付剩余 8 份源文件（合计 2,733 行 TS，`scc_deferred_sources = []`）：

- 主入口 `packages/boot/app-boot/src/index.ts`（blob `40ff3068c7bdddadad715a0c35679d8fa5a78a02`，1,286L）-> `src/index.at`
- 7 份 `scc_peer_sources`：
  1. `packages/boot/app-boot/src/profile.ts`（blob `32719f2484f4504076bfeaaf91fc6542a2805768`，762L）-> `src/profile.at`
  2. `packages/boot/app-boot/src/profile-plugins.ts`（blob `268d000f5aefecbbc1f4792014f03afdbfbff40c`，133L）-> `src/profile_plugins.at`
  3. `packages/boot/app-boot/src/profile-sanitize.ts`（blob `bc410d93c1be07e15eee57b9b82cf1453b2bd36d`，34L）-> `src/profile_sanitize.at`
  4. `packages/boot/app-boot/src/profile-context.ts`（blob `e2ebfad5ce813370930caae11c7997add252893f`，85L）-> `src/profile_context.at`
  5. `packages/boot/app-boot/src/profile-resolution/service.ts`（blob `6e73c16c1a4addf15eebdccb76ce0b8786043a02`，148L）-> `src/profile_resolution_service.at`
  6. `packages/boot/app-boot/src/config-schema/collect.ts`（blob `4bd1e7a40beac4255fb2c457451db9d9258c40dd`，249L）-> `src/config_schema_collect.at`
  7. `packages/boot/app-boot/src/config-schema/index.ts`（blob `44bb5532495445c2014046c519a55893c4364ae3`，36L）-> `src/config_schema_index.at`
- 内部拆环辅助 `src/patch_files.at`（`scc_shared_targets`）：承接 `load_optional_patches` / `load_overlay_patches` / `anchor_inserted_plugin_names` / `parse_patch_list`，避免 `profile.at` 与 `profile_context.at` 反向导入 `index.at`，同时由 `index.at` 完整 `pub use` 重导出。

冻结 RC5（`9c2670d3bce5` 孤立归档）10 份 Vitest 规格基线实测：**`250/250` 通过、`0` 失败、`0` 跳过**：
- `app-boot.spec.ts`（94）、`profile.spec.ts`（37）、`config-schema.spec.ts`（57）、`user-patches.spec.ts`（21）、`profile-resolution-service.spec.ts`（12）、`config-reload.spec.ts`（10）、`profile-plugins.spec.ts`（7）、`config-dump.spec.ts`（6）、`profile-sanitize.spec.ts`（5）、`loader-shape.compat.spec.ts`（1）。

## 1. 目标

- 更新 `packages/boot/app-boot/pac.at` 补齐 `group`、`home_paths`、`package_manifest`、`official_bundles`、`launch_environment` 依赖，并同步 `tools/dsh/verify.py` 中 `PLAN_SPECS["038"]`～`"041"` 的 `auto_pac_deps`。
- 纯 Auto 实现 `patch_files.at`、`profile.at`、`profile_plugins.at`、`profile_sanitize.at`、`profile_context.at`、`profile_resolution_service.at`、`config_schema_collect.at`、`config_schema_index.at` 与主入口桶 `index.at`（含 `resolve_config_path`、`load_env`、`load_layered_env`、`recompose_profile`、`reconcile_profile_patches`、`render_config_dump`、`mount_root_include`、`install_fail_loud`、`StartupError`、`audit_startup_entries`、`boot` 及全部子模块桶重导出）。
- 补齐 `upstream/dsh.lock`（`[leaves."041"]` + 7 条 `scc_peer_sources` + `scc_shared_targets`）、8 份 TOML 映射、`tools/dsh/verify.py`（`PLAN_SPECS["041"]`）、双端探针 `tools/dsh/probes/app-boot-index{,-types}.ts`、Auto 用例 `packages/boot/app-boot/tests/app_boot_index.spec.at`（4 cases × 2 steps = 8 traces）与 `tests/test_dsh_041_app_boot_index.py`。

## 2. 架构方案

1. **零原生绑定纯 Auto**：严格零 `use.rs` / `extern "C"`，跨包 `use` 仅经 `.index.*` 桶；使用 `profile_resolution_legacy_links` 的纯 Auto VFS（扩展 `vfs_rename` / `vfs_unlink` / `vfs_readlink` 等原语），全部过程无需宿主真实文件系统旁路。
2. **Worktree 与线性合入约束**：全部开发与测试在 `D:/autostack/.wt/musk-041/auto-musk`（分支 `plan-041-dev`）执行；收尾按 `wt-guard` -> `git rebase main` -> `wt-guard` -> `--ff-only` 合回 `main`。

## 3. 任务拆分

- **T-01**：建立工作树、验证 `wt-guard`、起草计划书、更新 Roadmap 与 `packages/boot/app-boot/pac.at`。
- **T-02**：纯 Auto 实现 `patch_files.at`、`profile.at`、`profile_plugins.at`、`profile_sanitize.at`、`profile_context.at`、`profile_resolution_service.at`、`config_schema_collect.at`、`config_schema_index.at`、`index.at`。
- **T-03**：补齐 `upstream/dsh.lock`、8 份 TOML 映射、`tools/dsh/verify.py`、双端探针 `app-boot-index{,-types}.ts`、Auto 用例 `app_boot_index.spec.at` 与 `tests/test_dsh_041_app_boot_index.py`。
- **T-04 & T-05**：运行 `check-source 041`、`compare 041`（`vitest=250/250`, `pending=0`, `auto_cases=4`, `traces=8`, `first_diff=null`）、`unittest tests/test_dsh_041_app_boot_index.py -v`（`4/4 OK`）、V-05 回归（`010`/`027`/`030`/`032`/`038`/`039`/`040` 与 `test_dsh_011_verify_contract.py`）、纯净扫描与 `wt-guard`，提交干净基线。
- **T-06**：派遣独立只读 `self` 复审 subagent 核查已提交基线，取得 `VERDICT: PASS`（`blocking_findings: 0`）。
- **T-07**：产出正式复审 `docs/reviews/041-dsh-app-boot-index.md`、交付报告 `docs/reports/041-dsh-app-boot-index.md`，更新 `docs/designs/014-native-harness.md` 与 `docs/roadmaps/native-harness.md`，归档计划书，`wt-guard` + `rebase main` + `wt-guard` + `--ff-only` 合回并复验 `main`。
