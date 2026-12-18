# PLAN-041 交付报告 · App-Boot 入口、Profile 全周期与 Schema 收集（`@deepseek-ai/dsh-app-boot` 22/22 闭环）

> 2026-12-18。[归档 Plan](../plans/archived/041-dsh-app-boot-index.md) · [独立复审](../reviews/041-dsh-app-boot-index.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r3-b--启动装配命令行与设置cmdline--app-boot--config-editor--settings)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：`@deepseek-ai/dsh-app-boot` 收官 8 份源文件（`profile-resolution/service.ts`、`profile.ts`、`profile-plugins.ts`、`profile-sanitize.ts`、`profile-context.ts`、`config-schema/collect.ts`、`config-schema/index.ts`、`index.ts`，含 `service.ts` 与 `profile.ts <-> index.ts` 强连通环）与 10 份 Vitest spec（共 `250/250` 通过、`0` 跳过）。
- **阶段定位**：**R3-B 第九片**，衔接 `PLAN-038`/`039`/`040`，完整闭合 `@deepseek-ai/dsh-app-boot` 全包 `22/22` 源文件（纯 Auto 零 `.rs`/`use.rs`/`extern "C"`），交接最后一片 `PLAN-042`（`config-editor` + `settings`）完成 R3-B。

## 交付范围

- **纯 Auto `packages/boot/app-boot/` 更新 [`pac.at`](../../packages/boot/app-boot/pac.at)（12 个跨包依赖）并新增 9 个模块（含共享核拆环）**：
  - [`patch_files.at`](../../packages/boot/app-boot/src/patch_files.at)：共享底层核（`anchor_inserted_plugin_names`、`parse_patch_list`、`load_optional_patches`、`load_overlay_patches`），消除 `profile_plugins`/`profile_context`/`index` 间循环导入。
  - [`profile.at`](../../packages/boot/app-boot/src/profile.at)：`PROFILES_DIR`/`PROFILE_PATCH_FILENAME`、`bundle_patch_files`/`bundle_patch_paths`、`report_skipped_bundles`、`resolve_profile_dir`/`init_profile`/`remove_link_projections`/`create_runtime_resolution`/`ProfileRuntimeResolution`/`read_profile_manifest`/`write_profile_manifest`/`resolve_bundle_dir`/`load_profile_directory`/`load_profile`/`compose_entries`。
  - [`profile_plugins.at`](../../packages/boot/app-boot/src/profile_plugins.at)：`read_profile_plugins`、`write_profile_bundles`、`reconcile_profile_plugins`。
  - [`profile_sanitize.at`](../../packages/boot/app-boot/src/profile_sanitize.at)：`sanitize_profile`（及 VFS 确定性备份时间钩子 `set_sanitize_clock_ms`）。
  - [`profile_context.at`](../../packages/boot/app-boot/src/profile_context.at)：`ProfilePnpmInvocation`、`ProfileContext`、`resolve_telemetry_patch`、`read_bundle_patches`、`read_profile_patches`（含对象无 `patches` 时回退 `load_optional_patches`）。
  - [`profile_resolution_service.at`](../../packages/boot/app-boot/src/profile_resolution_service.at)：Cordis `Service` 子类 `PluginPackages`（经 Proxy 槽读写、`replace`、`refresh`（含异步 `refresh_then`）、`package_of`/`meta_of` 与 `ctx.effect` 清理）。
  - [`config_schema_collect.at`](../../packages/boot/app-boot/src/config_schema_collect.at) & [`config_schema_index.at`](../../packages/boot/app-boot/src/config_schema_index.at)：`collect_config_schemas` 与 `generate_config_schema`（`install_runtime_interception` 必回收、`EntryGroup.key` 原生载体、`cordis:include` 递归/环诊断、禁用载体跳过与 `build_config_schema_document` 聚合）。
  - [`index.at`](../../packages/boot/app-boot/src/index.at)：全包公共重导出桶（含 `ProfileCompatibility` 与 `make/is_profile_runtime_resolution`）、`resolve_config_path`、`load_env`/`load_layered_env`、`render_config_dump`、`recompose_profile`/`reconcile_profile_patches`、`mount_root_include`（`HostResolvedRootInclude`）、`audit_startup_entries`/`make_startup_error`（非可枚举 diagnostic 字段 + Symbol 标记 + `name: "Error"` 对齐）、`install_fail_loud` 与 `boot`（`diagnostics.fiber` 绑定 exporter）。
  - 共享模块扩展：[`bundle_platform.at`](../../packages/boot/app-boot/src/bundle_platform.at)、[`compatibility_preflight.at`](../../packages/boot/app-boot/src/compatibility_preflight.at)、[`profile_resolution_legacy_links.at`](../../packages/boot/app-boot/src/profile_resolution_legacy_links.at)、[`profile_resolution_resolver.at`](../../packages/boot/app-boot/src/profile_resolution_resolver.at) 与 [`vendor/loader/src/config_runtime.at`](../../vendor/loader/src/config_runtime.at)（`entry_init_inner` 改经 `tree_js.import` 动态分发，修复 `EntryTree` 子类方法覆写拦截）。
- **验证基建与对照产物**：更新 [`upstream/dsh.lock`](../../upstream/dsh.lock)（`[leaves."041"]` + 7 peer + `scc_shared_targets`）、新增 8 份 TOML 映射（共 `63` 符号）、更新 [`tools/dsh/verify.py`](../../tools/dsh/verify.py)（`PLAN_SPECS["041"]` 及 `038`/`039`/`040` `auto_pac_deps`）、新增 [`tools/dsh/probes/app-boot-index.ts`](../../tools/dsh/probes/app-boot-index.ts)、[`tools/dsh/probes/app-boot-index-types.ts`](../../tools/dsh/probes/app-boot-index-types.ts)、[`packages/boot/app-boot/tests/app_boot_index.spec.at`](../../packages/boot/app-boot/tests/app_boot_index.spec.at) 与 [`tests/test_dsh_041_app_boot_index.py`](../../tests/test_dsh_041_app_boot_index.py)。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **冻结 Vitest 原测（RC）** | 10 份 spec（`app-boot`、`profile`、`config-schema`、`user-patches`、`profile-resolution-service`、`config-reload`、`profile-plugins`、`config-dump`、`profile-sanitize`、`loader-shape.compat`） | **`250/250` 通过、`0` 跳过** |
| **双端行为对照（TS RC vs Auto A2R）** | [`app-boot-index.ts`](../../tools/dsh/probes/app-boot-index.ts) vs [`app_boot_index.spec.at`](../../packages/boot/app-boot/tests/app_boot_index.spec.at) | **`compare 041` `auto_cases=4, traces=8, first_diff=null`**（含 `bareModuleBaseUrl` `@test/host-bare-plug` `barePlugLoaded=true`、`PluginPackages.refresh`、`collect/generateConfigSchema`、`boot` `StartupError`/`installFailLoud`；`exits.type_probe=0`, `engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=b60f7e0f99431663`） |
| **来源、单测、变异与负控** | [`test_dsh_041_app_boot_index.py`](../../tests/test_dsh_041_app_boot_index.py)、`wt-guard` | `check-source 041` PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=63`）；全套 `unittest` **`4/4 OK`**（`863.121s`；含 `source_blob`/`test_blob`/非桶导入负控、4 项语义变异负控与 `tsc` 负控）；零 `.rs` / `use.rs` / `extern "C"`、`wt-guard` `clean` |
| **Loader 与跨期回归（V-05）** | `029`、`030`、`031`、`032`、`038`、`039`、`040`、`011` | `compare 029`（`8` traces）、`030`（`5/5` + `8` traces）、`031`（`7/7` + `8` traces）、`032`（`11/11` + `8` traces）、`038`（`140/140` + `8` traces）、`039`（`117/117` + `8` traces）、`040`（`363/363` + `8` traces）与 `test_dsh_011_verify_contract.py`（`4/4 OK`，`145.727s`）全部通过 |

## 交接下一片（`PLAN-042` · R3-B 收官）

- **PLAN-042**：`packages/boot/config-editor/src/index.ts` + `packages/settings/settings/src/{types,schema,index}.ts`（闭合 `config-editor` 与 `settings` 4/4，正式完成 R3-B 并进入 R4）。

## 提交记录（`plan-041-dev`）

| 提交 | 内容 |
|---|---|
| `d1ebb0b` | `feat(app-boot): port @deepseek-ai/dsh-app-boot index, profile, and config-schema collector (PLAN-041)` |
| `3031758` | `fix(app-boot): dispatch loader tree.import and resolve PLAN-041 review findings`（次轮独立复审 `blocking_findings: 0` 通过） |
| 收尾文档提交 | T-06 独立复审报告（[`041-dsh-app-boot-index.md`](../reviews/041-dsh-app-boot-index.md)）、本交付报告、`docs/designs/014-native-harness.md` §2.1、`docs/roadmaps/native-harness.md` 回标与计划归档 [`docs/plans/archived/041-dsh-app-boot-index.md`](../plans/archived/041-dsh-app-boot-index.md) |
