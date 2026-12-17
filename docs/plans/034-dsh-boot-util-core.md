---
plan_id: PLAN-034
status: in_progress
feature_name: R3-B 启动前置纯逻辑工具包（Package-Manifest / Official-Bundles / Brand / Launch-Environment）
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

# PLAN-034 · R3-B 启动前置纯逻辑工具包（Package-Manifest / Official-Bundles / Brand / Launch-Environment）

## 0. 变更摘要

R3-B 第二片，前置为 `PLAN-010`、`PLAN-027`、`PLAN-033`。本计划以纯 Auto 原生交付 `app-boot` 与 `settings` 所依赖的 4 个零文件系统依赖核心工具包（共 8 个源文件，对应冻结 RC 的 18 项 Vitest 原测）：
- `@deepseek-ai/dsh-package-manifest`（`packages/util/package-manifest/src/{types,index}.ts`）
- `@deepseek-ai/dsh-official-bundles`（`packages/util/official-bundles/src/{bundles,plugin-manager,catalog.generated,index}.ts`，2 项 Vitest）
- `@deepseek-ai/dsh-brand`（`packages/util/brand/src/index.ts`，1 项 Vitest）
- `@deepseek-ai/dsh-launch-environment`（`packages/util/launch-environment/src/index.ts`，15 项 Vitest）

## 1. 目标

- 新增纯 Auto 包：
  - `packages/util/package-manifest/`（`pac.at`、`src/{types,index}.at`）：镜像 `DshPackageManifest`、`DshManifest`、`LocalizedText`、`PluginLocalizedMeta`、`DshEnginesManifest`、`DshBundleManifest`、`DshProfileManifest`、`DshClientManifest` 结构声明与 `index.at` 桶导出。
  - `packages/util/official-bundles/`（`pac.at`、`src/{bundles,plugin_manager,catalog_generated,index}.at`）：镜像 `PROFILE_TEMPLATES`、`INSTALLATION_OWNED_PROFILE_TUPLES`、`RETIRED_BUNDLES`、`DEFAULT_PROFILE_BUNDLES`、`OPTIONAL_BUNDLES`、`ON_DEMAND_BUNDLES`、`PROTECTED_PLUGINS`、`HIDDEN_BUNDLES`、`EXTENSION_BUNDLES`、`MORE_BUNDLES`、`EXPERIMENTAL_BUNDLES`、`OFFICIAL_ON_DEMAND_CATALOG`（完整保留多语文本与 `data:image/svg+xml;base64,...` 图标）、`OfficialBundleCatalogEntry` 与桶导出。
  - `packages/util/brand/`（`pac.at`、`src/index.at`）：镜像 `Branded`、`BrandedNumber`、`brand_string`、`brand_number`（含值不变与名义身份）。
  - `packages/util/launch-environment/`（`pac.at`、`src/index.at`）：镜像 `LaunchEnvironmentSource`、`LaunchEnvironmentEntry`、`LaunchEnvironmentSnapshot`、`LaunchEnvironmentLayerInput`、`create_launch_environment_snapshot`（规范层序 `process > project-env > user-env`、深度复制隔离、`path` 可选保留、空串保留、Win32 大写折叠 vs POSIX 精确大小写、`get`/`getFrom`）、`DSH_LAUNCH_ENVIRONMENT_KEY`、`launch_environment_of` 与 `launched_through_ssh`。
- 扩展 `tools/dsh/verify.py` 支持 `PlanSpec.extra_upstream_specs` 多 spec 文件 Vitest 实测并注册 `PLAN_SPECS["034"]`；更新 `upstream/dsh.lock`（`[leaves."034"]` + 7 条 peer）；新增 8 份 TOML 映射、`tools/dsh/probes/boot-util-core{,-types}.ts`、`packages/util/official-bundles/tests/boot_util_core.spec.at` 与 `tests/test_dsh_034_boot_util_core.py`。

## 2. 架构方案

1. **纯 Auto 与零外部运行时边界**：保持零 `use.rs`、零 `extern "C"`，跨包 `use` 仅经 `cosmokit.index.*`、`cordis.index.*`、`package_manifest.index.*`。
2. **环境与平台钩子可测试性**：纯 Auto 无 Node `process.platform`/`process.env` 全局变量；`launch-environment/src/index.at` 默认对齐 Windows 大小写折叠（`_is_win32 = true`）并暴露显式测试钩子 `set_launch_env_win32` / `set_process_env_fallback` / `reset_launch_env_test_hooks`（诚实登记于 `[gaps]`），以同时覆盖 Windows 折叠与 POSIX 精确回退分支。

## 3. 技术栈

Windows x64、Auto 原生 A2R（`auto.exe` + `AUTO_ACE_RUST="ace"`）、Python 3.11+（`python -B`）与冻结 RC 的 Node/TypeScript（`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`）。工作树 `D:/autostack/.wt/musk-034/auto-musk`（分支 `plan-034-dev`），零 junction/symlink。

## 4. 需求分析与背景调查

[设计 014](../designs/014-native-harness.md) · [执行路线](../roadmaps/native-harness.md) · 冻结源码 `9c2670d3bce5275e0d1610272958121af87787bb`：
- `packages/util/package-manifest/src/{types,index}.ts`
- `packages/util/official-bundles/src/{bundles,plugin-manager,catalog.generated,index}.ts`（原测 `official-bundles.spec.ts` 2 项）
- `packages/util/brand/src/index.ts`（原测 `brand.spec.ts` 1 项）
- `packages/util/launch-environment/src/index.ts`（原测 `launch-environment.spec.ts` 15 项）

## 5. 详细设计

- 更新：`docs/roadmaps/native-harness.md`、`upstream/dsh.lock`（`[leaves."034"]`）、`tools/dsh/verify.py`（`extra_upstream_specs` + `PLAN_SPECS["034"]`）。
- 新增：`docs/plans/034-dsh-boot-util-core.md`、4 个 Auto 包源码与测试、8 份 TOML 映射、`tools/dsh/probes/boot-util-core{,-types}.ts`、`tests/test_dsh_034_boot_util_core.py`。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：合入时登记 `PLAN-034` 4 包 8 文件映射、双端轨迹、18/18 Vitest、变异负控与回归结果。

## 6. 测试设计

```powershell
python -B tools/dsh/verify.py check-source 034 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 034 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_034_boot_util_core.py
```

- V-01 `official-bundles` 模板与集合：`PROFILE_TEMPLATES`（5 模式）、`INSTALLATION_OWNED_PROFILE_TUPLES`、`RETIRED_BUNDLES`、`DEFAULT_PROFILE_BUNDLES`、`OPTIONAL_BUNDLES`、`ON_DEMAND_BUNDLES` 与 5 个 `plugin-manager` 集合/有序列表精确逐项对照。
- V-02 `catalog.generated` 与 `package-manifest`：`OFFICIAL_ON_DEMAND_CATALOG` 与 `ON_DEMAND_BUNDLES` 顺序/长度/SVG data URL/8 语种元数据一致、`DshPackageManifest`/`DshBundleManifest`/`DshClientManifest`/`PluginLocalizedMeta` 结构封装校验。
- V-03 `brand`：字符串与整数/浮点 `brand_string`/`brand_number` 运行时值不变性与身份保持、`NaN`/负零/Unicode 字符串行为一致。
- V-04 `launch-environment`：层序 `process > project-env > user-env`（无视构造序与 `getFrom` 入参序）、`path` 字段有无、空字符串保留、传入对象后期篡改隔离、Win32 折叠 vs POSIX 大小写敏感、`launched_through_ssh` 仅认 `process` 层非空 `SSH_CONNECTION`/`SSH_TTY`、`launch_environment_of` 注入优先与回退、`tsc`/Auto 跨包正反控 + 4 项语义变异负控。
- V-05 回归：`check-source` + `compare`（`010`/`027`/`033`）与 `tests/test_dsh_011_verify_contract.py`。

## 7. 验收标准

- AC-01 纯 Auto（零 `use.rs`/零 `extern "C"`/全经桶入口导入），`check-source 034` 通过（8 文件映射全覆盖）。
- AC-02 `compare 034` 跑通 RC 3 份 Vitest（合计 `18/18` 通过）与双端 4 案 8 步轨迹全同（`first_diff=None`、`engine="a2r"`、`legacy_dispatches=0`、`ALL_SPEC_PASS|4`）。
- AC-03 `tests/test_dsh_034_boot_util_core.py` 4/4 与 V-05 回归全绿。
- AC-04 `T-06` 独立复审通过（`blocking_findings: 0`）并完成 `T-07` 报告、SD-01、Roadmap 收尾、归档、`--ff-only` 合入清理与主分支复验。

## 8. 执行步骤

- [x] **T-01**: 建立 `musk-034` worktree、编写 `docs/plans/034-dsh-boot-util-core.md` 并更新路线新增 `PLAN-034`
- [ ] **T-02**: 实现 4 个纯 Auto 包（`package-manifest`、`official-bundles`、`brand`、`launch-environment`）
- [ ] **T-03**: 扩展 `upstream/dsh.lock` 与 `tools/dsh/verify.py`（`extra_upstream_specs` + `PLAN_SPECS["034"]`），编写 8 份 TOML 映射、双端探针、`boot_util_core.spec.at` 与 `test_dsh_034_boot_util_core.py`
- [ ] **T-04**: 运行 `check-source 034`、`compare 034`（`18/18` Vitest + `8` traces）与全套单测修复至全绿（`4/4 OK`）
- [ ] **T-05**: 运行 V-05 回归（`010`/`027`/`033`/`011` 全绿）、`wt-guard` 与纯净性检查，提交 `plan-034-dev` 基线
- [ ] **T-06**: 执行独立复审并产出 `docs/reviews/034-dsh-boot-util-core.md`（`VERDICT: PASS`，`blocking_findings: 0`）
- [ ] **T-07**: 产出交付报告、更新 SD-01/Roadmap、归档计划、`wt-guard` + `rebase` + `--ff-only` 合入清理及主分支复验
