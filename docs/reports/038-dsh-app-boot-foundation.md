# PLAN-038 交付报告 · App-Boot 底座叶子模块（`@deepseek-ai/dsh-app-boot` 上游 4 份无环源文件）

> 2026-12-18。[归档 Plan](../plans/archived/038-dsh-app-boot-foundation.md) · [独立复审](../reviews/038-dsh-app-boot-foundation.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r3-b--启动装配命令行与设置cmdline--app-boot--config-editor--settings)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：`@deepseek-ai/dsh-app-boot`（`package.json` blob `0904a5ad462343d00c6799fbe665d0981a3acb50`，version `0.2.2-rc.5`）首批 4 份无环底座源文件（397 行 TS，4 份 Vitest 合计 `140/140` 项）。
- **阶段定位**：**R3-B 第六片**（`app-boot` 四分片拆解第一片，衔接 `PLAN-010`/`022`/`027`/`030`/`035`/`037`），为后续 `PLAN-039`（`config-schema` 投影）、`PLAN-040`（`profile-resolution` / `package-meta` / `compatibility-preflight`）与 `PLAN-041`（`profile` / `index` 22/22 收口）提供平台准入、插件/Profile 兼容与启动诊断底座。

## 交付范围

- **纯 Auto `packages/boot/app-boot/`（[`pac.at`](../../packages/boot/app-boot/pac.at) + 4 份 `src/*.at`）**：
  - [`bundle_platform.at`](../../packages/boot/app-boot/src/bundle_platform.at)：`UnsupportedBundlePlatformError`、`new_unsupported_bundle_platform_error` 与 `assert_bundle_platform`（11 个 Node 平台名 + `wsl` 非空校验、`native_command.index.is_wsl` 回退）。
  - [`plugin_compatibility.at`](../../packages/boot/app-boot/src/plugin_compatibility.at)：`PluginCompatibility`、`get_dsh_runtime_version`（默认读取冻结 RC `"0.2.2-rc.5"` 并提供 `set_app_boot_runtime_package_json` / `reset_app_boot_runtime_package_json` 测试注入钩子）、`evaluate_plugin_compatibility`、`plugin_compatibility_warning` 及内建纯 Auto SemVer 2.0 解析与 `{ includePrerelease: true }` 范围求值（`has_own` 严格自有属性、`engines.dsh` 单决非重写、`peerDependencies` 重写与全键类型检查）。
  - [`profile_compatibility.at`](../../packages/boot/app-boot/src/profile_compatibility.at)：`PROFILE_COMPATIBILITY_FILENAME`、`is_exact_plugin_version`、`validate_plugin_version_exemption`、`ProfileCompatibility`、`read_profile_compatibility`、`read_profile_version_exemptions` 与 `set_profile_version_exemption`（npm 包名正则等价、坏 JSON/非对象容错、`accept_risk`/当前运行时校验、基于 `atomic_write.index` 锁与 `0o600` 原子写的授权/历史撤销）。
  - [`startup_diagnostics.at`](../../packages/boot/app-boot/src/startup_diagnostics.at)：`StartupPluginState`、`StartupServiceState`、`StartupCompositionDiagnostic` 与 `capture_startup_composition`（真实 `Context` + `Loader` 快照、禁用/抛错/`pluginPackages` 容错、缺失依赖服务与 `same-scope`/`other-scope` 归因、非 `active` 前置保序及 256 插件/256 服务上限计数）。
- **验证基建与对照产物**：扩展 [`tools/dsh/verify.py`](../../tools/dsh/verify.py)（`PLAN_SPECS["038"]`）、更新 [`upstream/dsh.lock`](../../upstream/dsh.lock)（`[leaves."038"]` + 3 条 `scc_peer_sources`）、新增 4 份 TOML 映射（[`upstream/maps/packages/boot/app-boot/src/`](../../upstream/maps/packages/boot/app-boot/src/bundle-platform.toml)）、[`tools/dsh/probes/app-boot-foundation.ts`](../../tools/dsh/probes/app-boot-foundation.ts)、[`tools/dsh/probes/app-boot-foundation-types.ts`](../../tools/dsh/probes/app-boot-foundation-types.ts)、[`packages/boot/app-boot/tests/app_boot_foundation.spec.at`](../../packages/boot/app-boot/tests/app_boot_foundation.spec.at) 与 [`tests/test_dsh_038_app_boot_foundation.py`](../../tests/test_dsh_038_app_boot_foundation.py)。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **冻结 Vitest 原测（RC）** | 4 份 spec（`bundle-platform` 17 + `plugin-compatibility` 87 + `profile-compatibility` 27 + `startup-diagnostics` 9） | **`vitest = 140/140` passed, `0` skipped** |
| **双端行为对照（TS RC vs Auto A2R）** | [`app-boot-foundation.ts`](../../tools/dsh/probes/app-boot-foundation.ts) vs [`app_boot_foundation.spec.at`](../../packages/boot/app-boot/tests/app_boot_foundation.spec.at) | **`compare 038` `auto_cases=4, traces=8, first_diff=null`**（`exits.type_probe=0`、`engine="a2r"`、`legacy_dispatches=0`、基线 `bin_sha256=5fb1817d54a80adc` / 复审 `bin_sha256=c16e4de1a0cd1e34`） |
| **来源、单测、变异与跨包消费** | [`test_dsh_038_app_boot_foundation.py`](../../tests/test_dsh_038_app_boot_foundation.py)、`wt-guard` | `check-source 038` PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=17`）；全套 `unittest` **`4/4 OK`**（开发 `844.396s` / 复审 `988.889s`；含来源/桶绕过负控、4 项语义变异负控、`tsc` 正反探针与 `app_boot` 跨包消费正反例）；`packages/boot/app-boot` 零禁止项、`wt-guard` `clean` |
| **跨期回归（V-05）** | `010`、`027`、`030`、`035`、`037`、`011` | `compare 010`（`4` traces）、`compare 027`（`8` traces）、`compare 030`（`5/5` Vitest + `8` traces）、`compare 035`（`51/51` Vitest + `8` traces）、`compare 037`（`95/95` Vitest + `8` traces）与 `test_dsh_011_verify_contract.py`（`4/4 OK`，`152.954s`）全部通过 |

## 交接下一片（`PLAN-039`～`042`）

- **PLAN-039**：`packages/boot/app-boot/src/config-schema/{types,native,pattern,projector,document}.ts`（5 文件、797 行 TS、117 项 Vitest）。
- **PLAN-040**：`packages/boot/app-boot/src/{profile-resolution/{legacy-links,resolver,worker-bootstrap,service},package-meta,compatibility-preflight}.ts`（6 文件、1,652 行 TS）。
- **PLAN-041**：`packages/boot/app-boot/src/{profile,profile-plugins,profile-sanitize,profile-context,config-schema/{collect,index},index}.ts`（7 文件、2,585 行 TS，收口 `app-boot` 22/22）。
- **PLAN-042**：`packages/boot/config-editor/src/index.ts` + `packages/settings/settings/src/{types,schema,index}.ts`（收口 `settings` 4/4 与 R3-B）。

## 提交记录（`plan-038-dev`）

| 提交 | 内容 |
|---|---|
| `29b69c9` | `plan-038: port app-boot foundation leaves to pure Auto`（首轮独立复审通过 `blocking_findings: 0`） |
| 收尾文档提交 | T-06 独立复审报告（[`038-dsh-app-boot-foundation.md`](../reviews/038-dsh-app-boot-foundation.md)）、本交付报告、`docs/designs/014-native-harness.md` §2.1 SD-01、`docs/roadmaps/native-harness.md` 回标与计划归档 [`docs/plans/archived/038-dsh-app-boot-foundation.md`](../plans/archived/038-dsh-app-boot-foundation.md) |
