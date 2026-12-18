# PLAN-040 交付报告 · App-Boot Profile 解析、包元信息与兼容预检（`@deepseek-ai/dsh-app-boot` 第三批无环子系统）

> 2026-12-18。[归档 Plan](../plans/archived/040-dsh-app-boot-resolution.md) · [独立复审](../reviews/040-dsh-app-boot-resolution.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r3-b--启动装配命令行与设置cmdline--app-boot--config-editor--settings)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：`@deepseek-ai/dsh-app-boot` 第三批严格无环源文件 5 份（合计 1,504 行 TS，对应的 4 份 Vitest spec 共 `368` 项；有运行期环路导入 `../profile.ts` 的 `profile-resolution/service.ts` 显式归入 `PLAN-041`，确保 `PLAN-040` `scc_deferred_sources = []`）。
- **阶段定位**：**R3-B 第八片**（`app-boot` 第三批无环子系统，衔接 `PLAN-038`/`039`），交付模块/Profile 运行时路由拦截、Worker 解析引导、插件静态多语种与图标元信息读取及 Profile/Patch 兼容性预检，交接 `PLAN-041` 收口 `app-boot` 22/22。

## 交付范围

- **纯 Auto `packages/boot/app-boot/` 补充 [`pac.at`](../../packages/boot/app-boot/pac.at)（新增 `dep "include"`）并新增 5 份无环模块**：
  - [`profile_resolution_legacy_links.at`](../../packages/boot/app-boot/src/profile_resolution_legacy_links.at)：`real_module_directory`、`real_module_file` 及共享纯 Auto VFS（含 `_vfs_byte_lens` / `vfs_read_byte_len` 精准尺寸追踪与 `vfs_stat` 竞态钩子）。
  - [`profile_resolution_resolver.at`](../../packages/boot/app-boot/src/profile_resolution_resolver.at)：`bare_package_name`、`ResolutionRestartRequired`、`install_runtime_interception`（含 `packageDir`、`replace`、`dispose`、`MovedDirectories`、`ResolutionRouter`、`router_route_local_package` `"linked"` 层守卫、ESM/CJS 拦截钩子、Worker 环境数据、#imports 解析与 `cjs_node_module_paths`）与 `register_worker_resolution`。
  - [`profile_resolution_worker_bootstrap.at`](../../packages/boot/app-boot/src/profile_resolution_worker_bootstrap.at)：`bootstrap_worker_resolution`（读取 `WORKER_RESOLUTION_KEY` 并自动注册运行时拦截）及可注入安装器辅助。
  - [`package_meta.at`](../../packages/boot/app-boot/src/package_meta.at)：`resolve_plugin_resource` 与 `read_plugin_meta`（v1/v2 `ModuleLoader` 解析、`LANGUAGE_ID` 文件名与大小写去重、English 目录边界、`icon_of` 相对路径与越界检查、MIME 校验及 256 KiB 体积限制 + Base64 data URL 编码）。
  - [`compatibility_preflight.at`](../../packages/boot/app-boot/src/compatibility_preflight.at)：`prepare_profile_entries` 与 `prepare_profile_patches`（兼容性校验、组与 `cordis:include` 递归/环路检测、`initial` 回退、经 `include.index` 整合 `apply_entry_patches` 与格式化诊断 stderr 输出）。
- **验证基建与对照产物**：扩展 [`tools/dsh/verify.py`](../../tools/dsh/verify.py)（`PLAN_SPECS["040"]` 与 `"038"`/`"039"` `auto_pac_deps` 对齐 `include`）、更新 [`upstream/dsh.lock`](../../upstream/dsh.lock)（`[leaves."040"]` + 4 条 `scc_peer_sources`）、新增 5 份 TOML 映射（[`compatibility-preflight.toml`](../../upstream/maps/packages/boot/app-boot/src/compatibility-preflight.toml)、[`package-meta.toml`](../../upstream/maps/packages/boot/app-boot/src/package-meta.toml)、[`legacy-links.toml`](../../upstream/maps/packages/boot/app-boot/src/profile-resolution/legacy-links.toml)、[`resolver.toml`](../../upstream/maps/packages/boot/app-boot/src/profile-resolution/resolver.toml)、[`worker-bootstrap.toml`](../../upstream/maps/packages/boot/app-boot/src/profile-resolution/worker-bootstrap.toml)）、[`tools/dsh/probes/app-boot-resolution.ts`](../../tools/dsh/probes/app-boot-resolution.ts)、[`tools/dsh/probes/app-boot-resolution-types.ts`](../../tools/dsh/probes/app-boot-resolution-types.ts)、[`packages/boot/app-boot/tests/app_boot_resolution.spec.at`](../../packages/boot/app-boot/tests/app_boot_resolution.spec.at) 与 [`tests/test_dsh_040_app_boot_resolution.py`](../../tests/test_dsh_040_app_boot_resolution.py)。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **冻结 Vitest 原测（RC）** | 4 份 spec（`compatibility-preflight` 28 + `profile-resolution` 233 + `worker-bootstrap` 2 + `package-meta` 105 = 368） | **总计 `368` 项；Win32 非提权基线 `363` 通过 + `5` 受控跳过**（4 项文件 symlink `EPERM` + 1 项 NTFS 大小写无关自跳过，并在 Auto VFS 全覆补验） |
| **双端行为对照（TS RC vs Auto A2R）** | [`app-boot-resolution.ts`](../../tools/dsh/probes/app-boot-resolution.ts) vs [`app_boot_resolution.spec.at`](../../packages/boot/app-boot/tests/app_boot_resolution.spec.at) | **`compare 040` `auto_cases=4, traces=8, first_diff=null`**（`vitest=363/363`, `vitest_pending=5`, `exits.type_probe=0`, `engine="a2r"`, `legacy_dispatches=0`, 基线 `bin_sha256=c202e446538d4809` / 复审 `b5feb1a7050fce58`） |
| **来源、单测、变异与负控** | [`test_dsh_040_app_boot_resolution.py`](../../tests/test_dsh_040_app_boot_resolution.py)、`wt-guard` | `check-source 040` PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=11`）；全套 `unittest` **`4/4 OK`**（`895.549s`；含 `source_blob`/`test_blob`/非桶导入负控、4 项语义变异负控与 `tsc` 负控）；零 `.rs` / `use.rs` / `extern "C"`、`wt-guard` `clean` |
| **跨期回归（V-05）** | `010`、`027`、`030`、`032`、`038`、`039`、`011` | `compare 010`（`4` traces）、`compare 027`（`8` traces）、`compare 030`（`5/5` + `8` traces）、`compare 032`（`11/11` + `8` traces）、`compare 038`（`140/140` + `8` traces）、`compare 039`（`117/117` + `8` traces）与 `test_dsh_011_verify_contract.py`（`4/4 OK`，`149.078s`）全部通过 |

## 交接下一片（`PLAN-041`～`042`）

- **PLAN-041**：`packages/boot/app-boot/src/{profile-resolution/service,profile,profile-plugins,profile-sanitize,profile-context,config-schema/{collect,index},index}.ts`（8 文件，含 `service.ts` + `profile.ts <-> index.ts` SCC 与 `collect.ts`，完整闭合 `app-boot` 22/22）。
- **PLAN-042**：`packages/boot/config-editor/src/index.ts` + `packages/settings/settings/src/{types,schema,index}.ts`（闭合 `settings` 4/4 与 `config-editor`，完成 R3-B）。

## 提交记录（`plan-040-dev`）

| 提交 | 内容 |
|---|---|
| `8cbf0a5` | `feat(app-boot): port PLAN-040 profile resolution, package-meta & compatibility-preflight`（独立复审 `blocking_findings: 0` 一次性通过） |
| 收尾文档提交 | T-06 独立复审报告（[`040-dsh-app-boot-resolution.md`](../reviews/040-dsh-app-boot-resolution.md)）、本交付报告、`docs/designs/014-native-harness.md` §2.1、`docs/roadmaps/native-harness.md` 回标与计划归档 [`docs/plans/archived/040-dsh-app-boot-resolution.md`](../plans/archived/040-dsh-app-boot-resolution.md) |
