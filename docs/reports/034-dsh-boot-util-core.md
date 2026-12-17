# PLAN-034 交付报告 · 启动前置纯逻辑工具包（Package-Manifest / Official-Bundles / Brand / Launch-Environment）

> 2026-12-18。[归档 Plan](../plans/archived/034-dsh-boot-util-core.md) · [独立复审](../reviews/034-dsh-boot-util-core.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r3-b--启动装配命令行与设置cmdline--app-boot--config-editor--settings)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：
  - `@deepseek-ai/dsh-package-manifest`：`packages/util/package-manifest/src/{types,index}.ts`
  - `@deepseek-ai/dsh-official-bundles`：`packages/util/official-bundles/src/{bundles,plugin-manager,catalog.generated,index}.ts`（原测 `official-bundles.spec.ts` 2 项）
  - `@deepseek-ai/dsh-brand`：`packages/util/brand/src/index.ts`（原测 `brand.spec.ts` 1 项）
  - `@deepseek-ai/dsh-launch-environment`：`packages/util/launch-environment/src/index.ts`（原测 `launch-environment.spec.ts` 15 项）
- **阶段定位**：**R3-B 第二片**（衔接 `PLAN-010`/`027`/`033`），一次性交付 `app-boot` 与 `settings` 所需的全部 4 个零 Node-FS 纯逻辑工具包（共 8 个源码文件，对应冻结 RC 合计 18 项 Vitest 原测）。

## 交付范围

- **纯 Auto `packages/util/package-manifest/`（[`pac.at`](../../packages/util/package-manifest/pac.at)、[`src/types.at`](../../packages/util/package-manifest/src/types.at)、[`src/index.at`](../../packages/util/package-manifest/src/index.at)）**：
  - 实现并桶导出全 8 项结构类型封装：`DshEnginesManifest`、`DshBundleManifest`、`DshProfileManifest`、`DshClientManifest`、`LocalizedText`、`PluginLocalizedMeta`、`DshManifest`、`DshPackageManifest`。
- **纯 Auto `packages/util/official-bundles/`（[`pac.at`](../../packages/util/official-bundles/pac.at)、[`src/bundles.at`](../../packages/util/official-bundles/src/bundles.at)、[`src/plugin_manager.at`](../../packages/util/official-bundles/src/plugin_manager.at)、[`src/catalog_generated.at`](../../packages/util/official-bundles/src/catalog_generated.at)、[`src/index.at`](../../packages/util/official-bundles/src/index.at)）**：
  - 逐字对齐 `PROFILE_TEMPLATES`（5 条）、`INSTALLATION_OWNED_PROFILE_TUPLES`、`RETIRED_BUNDLES`、`DEFAULT_PROFILE_BUNDLES`、`OPTIONAL_BUNDLES`（16 项）、`ON_DEMAND_BUNDLES`（2 项）、`PROTECTED_PLUGINS`（17 项）、`HIDDEN_BUNDLES`（8 项）、`EXTENSION_BUNDLES`（3 项）、`MORE_BUNDLES`（11 项）、`EXPERIMENTAL_BUNDLES`（15 项）与 `OFFICIAL_ON_DEMAND_CATALOG`（完整保留 2 项 × 8 语种 UTF-8 文案与 1102 字符 `data:image/svg+xml;base64,...` 图标），提供 `OfficialBundleCatalogEntry` 与统一桶导出。
- **纯 Auto `packages/util/brand/`（[`pac.at`](../../packages/util/brand/pac.at)、[`src/index.at`](../../packages/util/brand/src/index.at)）**：
  - 实现 `Branded`、`BrandedNumber`、`brand_string`、`brand_number`、`brand_int`、`brand_js`（值不变与名义身份包装）。
- **纯 Auto `packages/util/launch-environment/`（[`pac.at`](../../packages/util/launch-environment/pac.at)、[`src/index.at`](../../packages/util/launch-environment/src/index.at)）**：
  - 实现 `dsh_launch_environment_key`、`source_order`、`lookup_key`、`LaunchEnvironmentSource`、`LaunchEnvironmentEntry`、`LaunchEnvironmentLayerInput`、`LaunchEnvironmentSnapshot`、`create_launch_environment_snapshot`（规范层序 `process > project-env > user-env`、深度复制隔离、可选 `path`、空串保留、Win32 大写折叠 vs POSIX 精确大小写）、`launch_environment_of`、`launched_through_ssh` 与记录于 `[gaps]` 的可测钩子。
- **验证基建与对照产物**：扩展 [`tools/dsh/verify.py`](../../tools/dsh/verify.py)（新增 `PlanSpec.extra_upstream_specs` 支持同 Plan 多 Vitest spec 汇总与 `PLAN_SPECS["034"]`）、更新 [`upstream/dsh.lock`](../../upstream/dsh.lock)（`[leaves."034"]` + 7 条 peer）、新增 8 份 TOML 映射（`upstream/maps/packages/util/{package-manifest,official-bundles,brand,launch-environment}/src/*.toml`）、[`tools/dsh/probes/boot-util-core.ts`](../../tools/dsh/probes/boot-util-core.ts)、[`tools/dsh/probes/boot-util-core-types.ts`](../../tools/dsh/probes/boot-util-core-types.ts)、[`packages/util/official-bundles/tests/boot_util_core.spec.at`](../../packages/util/official-bundles/tests/boot_util_core.spec.at) 与 [`tests/test_dsh_034_boot_util_core.py`](../../tests/test_dsh_034_boot_util_core.py)。严格零 `use.rs`、零 `extern "C"`，跨包 `use` 仅经 `<pkg>.index.*`。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **冻结 Vitest 原测（RC）** | `official-bundles.spec.ts`（2）+ `brand.spec.ts`（1）+ `launch-environment.spec.ts`（15） | **`vitest = 18/18` passed**（`vitest_total_count=18, vitest_pending_count=0`，0 改写） |
| **双端行为对照（TS RC vs Auto A2R）** | [`boot-util-core.ts`](../../tools/dsh/probes/boot-util-core.ts) vs [`boot_util_core.spec.at`](../../packages/util/official-bundles/tests/boot_util_core.spec.at) | **`compare 034` `auto_cases=4, traces=8, first_diff=null`**（`type_probe=0`、`engine="a2r"`、`legacy_dispatches=0`、`bin_sha256=2a4e84b32d99fea1` / 复审 `4c4505c049e1ba95`） |
| **来源、单测、变异与跨包消费** | [`test_dsh_034_boot_util_core.py`](../../tests/test_dsh_034_boot_util_core.py)、`wt-guard` | `check-source 034` PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=44`）；全套 `unittest` **`4/4 OK`**（`686.826s`；含来源/桶绕过负控、4 项语义变异负控、`tsc` 正反探针与四包 `index` 跨包消费正反例）；18 个 `.at` 文件零 `use.rs`/零 `extern "C"`、`wt-guard` `clean` |
| **跨期回归（V-05）** | `010`、`027`、`033`、`011` | `compare 010`（`4` traces）、`compare 027`（`8` traces）、`compare 033`（`20/20` Vitest + `8` traces）与 `test_dsh_011_verify_contract.py`（`4/4 OK`，`106.084s`）全部通过 |

## 提交记录（`plan-034-dev`）

| 提交 | 内容 |
|---|---|
| `43b74b4` | `plan-034: implement package-manifest, official-bundles, brand, and launch-environment in pure Auto`（首轮独立复审通过 `blocking_findings: 0`） |
| 收尾文档提交 | T-06 独立复审报告（[`034-dsh-boot-util-core.md`](../reviews/034-dsh-boot-util-core.md)）、本交付报告、`docs/designs/014-native-harness.md` §2.1 SD-01、`docs/roadmaps/native-harness.md` 回标与计划归档 [`docs/plans/archived/034-dsh-boot-util-core.md`](../plans/archived/034-dsh-boot-util-core.md) |
