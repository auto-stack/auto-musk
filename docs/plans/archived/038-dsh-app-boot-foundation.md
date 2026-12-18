---
plan_id: PLAN-038
status: done
feature_name: R3-B App-Boot 底座叶子模块（bundle-platform / compatibility / startup-diagnostics）
author: [Antigravity]
created_at: 2026-12-18
updated_at: 2026-12-18
plan_revision: 1
current_step: 7
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-038 · R3-B App-Boot 底座叶子模块（`@deepseek-ai/dsh-app-boot` 上游 4 份无环源文件）

## 0. 变更摘要

R3-B 第六片（`@deepseek-ai/dsh-app-boot` 第一阶段底座叶子模块），按冻结基线 `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）以纯 Auto 原生交付 `packages/boot/app-boot` 的 4 份无环基础源文件（合计 397 行 TS，对应 4 份 Vitest 原测合计 `140/140` 项通过）：
- `packages/boot/app-boot/src/bundle-platform.ts`（blob `216b1db29e133db1c9716b90119367b2b454146c`，35L；17 项 Vitest）
- `packages/boot/app-boot/src/plugin-compatibility.ts`（blob `2e4ca5736a775aceadb0a2a10140af61f94ed2ac`，117L；87 项 Vitest）
- `packages/boot/app-boot/src/profile-compatibility.ts`（blob `e0cf107f62649f3976954299285d022c2223c10a`，141L；27 项 Vitest）
- `packages/boot/app-boot/src/startup-diagnostics.ts`（blob `c9fe7299351d7ac998bb8326643d911e5641dc12`，104L；9 项 Vitest）

## 1. 目标

- 新增纯 Auto 包 `packages/boot/app-boot/`（`pac.at`、`src/{bundle_platform,plugin_compatibility,profile_compatibility,startup_diagnostics}.at`）：
  - `bundle_platform.at`：`UnsupportedBundlePlatformError` 与 `assert_bundle_platform`（校验 11 项 Node 平台或 `wsl`，复用到 `native_command.index.is_wsl` 检测，保留原型拒绝与异常字段 `platforms` / `name` / `message`）。
  - `plugin_compatibility.at`：`PluginCompatibility`、`get_dsh_runtime_version`（默认读取冻结 `app-boot/package.json` 版本 `"0.2.2-rc.5"` 并提供纯 Auto 注入钩子 `set_app_boot_runtime_package_json`）、`evaluate_plugin_compatibility` 与 `plugin_compatibility_warning`（内建纯 Auto SemVer 2.0 解析与含 `includePrerelease: true` 语义的范围求值、严格自有属性 `has_own` 检查、`engines.dsh` 单决与非重写、`peerDependencies` `workspace:^/~/*` 重写及全键字符串校验、精确 `name@version` + `runtimeVersion` 豁免）。
  - `profile_compatibility.at`：`PROFILE_COMPATIBILITY_FILENAME`、`is_exact_plugin_version`、`validate_plugin_version_exemption`、`ProfileCompatibility`、`read_profile_compatibility`、`read_profile_version_exemptions` 与 `set_profile_version_exemption`（npm 包名正则等价校验、坏文件容错拒写、`AtomicWriteMemoryHost` 排他锁 + `0o600` 原子写与历史运行时撤销）。
  - `startup_diagnostics.at`：`StartupPluginState`、`StartupServiceState`、`StartupCompositionDiagnostic` 与 `capture_startup_composition`（真实 Cordis `Context` + `Loader` 快照采集、禁配隔离/抛错防御、`pluginPackages` 版本查找、缺失依赖服务、`same-scope` / `other-scope` 注册归因、非 `'active'` 行前置保序与 256 行上限截断计数）。
- 更新 `upstream/dsh.lock`（`[leaves."038"]` + 3 条 `scc_peer_sources`）、新增 4 份 TOML 映射、扩展 `tools/dsh/verify.py`（`PLAN_SPECS["038"]`）、新增 `tools/dsh/probes/app-boot-foundation{,-types}.ts`、`packages/boot/app-boot/tests/app_boot_foundation.spec.at` 与 `tests/test_dsh_038_app_boot_foundation.py`。

## 2. 架构方案

1. **零原生绑定纯 Auto**：全包零原生绑定（`use.rs` / `extern "C"` 禁绝出现），跨包 `use` 仅经 `cosmokit.index.*`、`schemastery.index.*`、`cordis.index.*`、`loader.index.*`、`atomic_write.index.*`、`native_command.index.*` 与包内同行模块。
2. **可注入宿主边界 `[gaps]`**：`getDshRuntimeVersion` 默认嵌入冻结 RC `app-boot/package.json` 版本 `"0.2.2-rc.5"` 并支持测试覆写；`profile_compatibility.at` 复用 `atomic_write.index` 虚拟内存文件系统与锁宿主；纯 Auto SemVer 2.0 完整覆盖正则语法、范围交并、`^`/`~`/`x`/连字符与 `{ includePrerelease: true }` 语义。

## 3. 技术栈

Windows x64、Auto 原生 A2R（`auto.exe` + `AUTO_ACE_RUST="ace"`）、Python 3.11+（`python -B`）与冻结 RC 的 Node/TypeScript（`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`）。工作树 `D:/autostack/.wt/musk-038/auto-musk`（分支 `plan-038-dev`），零 junction/symlink。

## 4. 需求分析与背景调查

[设计 014](../designs/014-native-harness.md) · [执行路线](../roadmaps/native-harness.md) · 冻结源码 `9c2670d3bce5275e0d1610272958121af87787bb`：
- `packages/boot/app-boot/package.json`（blob `0904a5ad462343d00c6799fbe665d0981a3acb50`，version `0.2.2-rc.5`）
- `packages/boot/app-boot/src/{bundle-platform,plugin-compatibility,profile-compatibility,startup-diagnostics}.ts`
- `packages/boot/app-boot/tests/{bundle-platform,plugin-compatibility,profile-compatibility,startup-diagnostics}.spec.ts`（17 + 87 + 27 + 9 = 140 项）。

## 5. 详细设计

- 更新：`docs/roadmaps/native-harness.md`、`upstream/dsh.lock`（`[leaves."038"]`）、`tools/dsh/verify.py`（`PLAN_SPECS["038"]`）。
- 新增：`docs/plans/038-dsh-app-boot-foundation.md`、`packages/boot/app-boot/pac.at`、4 份 `src/*.at` 与 `tests/app_boot_foundation.spec.at`、4 份 TOML 映射、`tools/dsh/probes/app-boot-foundation{,-types}.ts`、`tests/test_dsh_038_app_boot_foundation.py`。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：合入时登记 `PLAN-038` 4 份 `app-boot` 基础文件映射、双端轨迹、`140/140` Vitest、变异负控与回归结果。

## 6. 测试设计

```powershell
python -B tools/dsh/verify.py check-source 038 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 038 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_038_app_boot_foundation.py
```

- V-01 `bundle-platform`：`undefined` 放行、11 平台 + `wsl` 正反校验、`UnsupportedBundlePlatformError` 字段、`dsh.bundle.platforms` 畸形清单拒绝。
- V-02 `plugin-compatibility`：`getDshRuntimeVersion`、`engines.dsh` 单决与不重写 `workspace:*`、`peerDependencies` 重写与全键类型校验、SemVer prerelease 范围、严格自有属性、`name@version` 豁免与精确告警文本。
- V-03 `profile-compatibility`：`isExactPluginVersion`、`validatePluginVersionExemption`、坏文件/目录容错读、原子授权/去重/`0o600`/撤销、`rewritable: false` 拒写。
- V-04 `startup-diagnostics`：真实 `Context` + `Loader` 禁用/挂起/抛错/`pluginPackages`/`same-scope` vs `other-scope`、非 `active` 前置保序、256 行与 256 服务上限计数、4 项语义变异负控与跨包正反控。
- V-05 回归：`compare 010`/`027`/`030`/`035`/`037` 与 `tests/test_dsh_011_verify_contract.py`。

## 7. 验收标准

- AC-01 纯 Auto（零原生绑定），`check-source 038` 通过。
- AC-02 `compare 038` 跑通 RC 4 份 Vitest（`140/140` 通过，`0` pending）与双端 4 案 8 步轨迹全同（`first_diff=None`、`engine="a2r"`、`legacy_dispatches=0`、`ALL_SPEC_PASS|4`）。
- AC-03 `tests/test_dsh_038_app_boot_foundation.py` 4/4 与 V-05 回归全绿。
- AC-04 `T-06` 独立复审通过（`blocking_findings: 0`）并完成 `T-07` 报告、SD-01、Roadmap 收尾、归档、`--ff-only` 合入清理与主分支复验。

## 8. 执行步骤

- [x] **T-01**: 建立 `musk-038` worktree、编写 `docs/plans/038-dsh-app-boot-foundation.md` 并更新路线拆解 `PLAN-038`～`042`
- [x] **T-02**: 实现纯 Auto `packages/boot/app-boot/` 4 份底座模块（`pac.at` 与 `bundle_platform` / `plugin_compatibility` / `profile_compatibility` / `startup_diagnostics`）
- [x] **T-03**: 更新 `upstream/dsh.lock` 与 `tools/dsh/verify.py`（`PLAN_SPECS["038"]`），编写 4 份 TOML 映射、双端探针、`app_boot_foundation.spec.at` 与 `test_dsh_038_app_boot_foundation.py`
- [x] **T-04**: 运行 `check-source 038`、`compare 038`（`140/140` Vitest + `8` traces）与全套单测修复至全绿（`4/4 OK`）
- [x] **T-05**: 运行 V-05 回归（`010`/`027`/`030`/`035`/`037`/`011` 全绿）、`wt-guard` 与纯净性检查，提交 `plan-038-dev` 基线
- [x] **T-06**: 执行独立复审并产出 `docs/reviews/038-dsh-app-boot-foundation.md`（`VERDICT: PASS`，`blocking_findings: 0`）
- [x] **T-07**: 产出交付报告、更新 SD-01/Roadmap、归档计划、`wt-guard` + `rebase` + `--ff-only` 合入清理及主分支复验
