---
plan_id: PLAN-040
status: done
feature_name: R3-B App-Boot Profile Resolution, Package-Meta & Compatibility-Preflight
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

# PLAN-040 · R3-B App-Boot Profile 解析、包元信息与兼容预检（`@deepseek-ai/dsh-app-boot` 第三批无环子系统）

## 0. 变更摘要

R3-B 第八片（`@deepseek-ai/dsh-app-boot` 第三批严格无环源文件），按冻结基线 `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）以纯 Auto 原生交付 5 份无环源文件（合计 1,504 行 TS）。注：`profile-resolution/service.ts`（blob `6e73c16c1a4addf15eebdccb76ce0b8786043a02`）存在运行期导入 `../profile.ts`（属于 `profile.ts <-> index.ts` 强连通分量），因此明确归入 `PLAN-041`，确保 `PLAN-040` 保持 100% 无环（`scc_deferred_sources = []`）。

5 份源文件与冻结 RC5 blob 如下：
- `packages/boot/app-boot/src/compatibility-preflight.ts`（blob `ae10be63e14b86f56bfde6c97756c1ba574346ba`，187L；主规格 `compatibility-preflight.spec.ts`，Win32 `27/28` + `1` 文件符号链接 EPERM 受控跳过）
- `packages/boot/app-boot/src/profile-resolution/legacy-links.ts`（blob `7d9c75f37a8660dd7bd57858a8979e67bef1b790`，33L）
- `packages/boot/app-boot/src/profile-resolution/resolver.ts`（blob `468ec82e245b2909cbfd0caafc886e749caa6636`，1,072L；`profile-resolution.spec.ts` Win32 `232/233` + `1` 文件符号链接 EPERM 受控跳过；`linked-resolution-matrix.spec.ts` 因运行时导入 `profile.ts` 并含海量矩阵，纳入 `resolver.toml` 跟踪并在探针覆盖 linked peer 投影）
- `packages/boot/app-boot/src/profile-resolution/worker-bootstrap.ts`（blob `f19b5a281be5e259b0260f5512254a07dcc0dd40`，12L；`profile-resolution-worker-bootstrap.spec.ts` `2/2`）
- `packages/boot/app-boot/src/package-meta.ts`（blob `b54a930724ae764d6a39a118ad0b46e0dc88f5e5`，200L；`package-meta.spec.ts` Win32 `102/105` + `2` 文件符号链接 EPERM + `1` NTFS 大小写无关自跳过）

组合 Vitest 门槛：总计 `368` 项（Win32 为 `363` 通过 + `5` 受控跳过，含 4 项 `vitest_exclude_names` 非提权文件符号链接 EPERM 与 1 项 NTFS 大小写自跳过）。

## 1. 目标

- 在 `packages/boot/app-boot/` 中补齐 `dep "include" { path: "../../../vendor/include" }` 并新增 5 个纯 Auto 模块：
  - `src/profile_resolution_legacy_links.at`：`real_module_directory`、`real_module_file` 及纯 Auto 虚拟文件系统/路径 URL 辅助。
  - `src/profile_resolution_resolver.at`：`bare_package_name`、`ResolutionRestartRequired`、`install_runtime_interception`（`RuntimeInterception.packageDir` / `replace` / `dispose`、`MovedDirectories`、`ResolutionRouter`、ESM/CJS 拦截、Worker 环境数据、#imports 解析）及 `register_worker_resolution`。
  - `src/profile_resolution_worker_bootstrap.at`：`bootstrap_worker_resolution` 与可注入测试辅助。
  - `src/package_meta.at`：`resolve_plugin_resource` 与 `read_plugin_meta`（多语言 JSON、回退顺序、目录越界限制、256 KiB 图标体积与 MIME Base64 编码）。
  - `src/compatibility_preflight.at`：`prepare_profile_entries` 与 `prepare_profile_patches`（兼容性校验、组/Include 递归检查、`apply_entry_patches` 整合与 stderr 诊断）。
- 更新 `upstream/dsh.lock`（`[leaves."040"]` + 4 条 `scc_peer_sources`）、新增 5 份 TOML 映射、更新 `tools/dsh/verify.py`（`PLAN_SPECS["040"]` 及 `038`/`039` 的 `include` 依赖）、新增双端探针 `tools/dsh/probes/app-boot-resolution{,-types}.ts`、Auto 用例 `packages/boot/app-boot/tests/app_boot_resolution.spec.at`（4 cases × 2 steps = 8 traces）与验收测试 `tests/test_dsh_040_app_boot_resolution.py`（含 4 组语义变异与正反对照）。

## 2. 架构方案

1. **零原生绑定纯 Auto**：严格零 `use.rs` / `extern "C"`，跨包 `use` 仅经 `.index.*` 桶（`cosmokit.index.*`、`schemastery.index.*`、`cordis.index.*`、`loader.index.*`、`include.index.*`、`atomic_write.index.*`）及同包模块。
2. **Worktree 与线性合入约束**：全部开发与测试在 `D:/autostack/.wt/musk-040/auto-musk`（分支 `plan-040-dev`）执行；收尾按 `wt-guard` -> `git rebase main` -> `wt-guard` -> `--ff-only` 合回 `main`。

## 3. 技术栈

Windows x64、Auto 原生 A2R（`auto.exe` + `AUTO_ACE_RUST="ace"`）、Python 3.11+（`python -B`）与冻结 RC 的 Node/TypeScript（`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`）。

## 4. 任务拆分

- **T-01**（已完成）：建立工作树、验证 `wt-guard`、起草计划书、更新 Roadmap 与 `packages/boot/app-boot/pac.at`。
- **T-02**（已完成）：纯 Auto 实现 `profile_resolution_legacy_links.at`、`profile_resolution_resolver.at`、`profile_resolution_worker_bootstrap.at`、`package_meta.at`、`compatibility_preflight.at`。
- **T-03**（已完成）：补齐 `upstream/dsh.lock`、5 份 TOML 映射、`tools/dsh/verify.py`、双端探针 `app-boot-resolution{,-types}.ts`、Auto 用例 `app_boot_resolution.spec.at` 与 `tests/test_dsh_040_app_boot_resolution.py`。
- **T-04 & T-05**（已完成）：运行 `check-source 040`、`compare 040`、`unittest tests/test_dsh_040_app_boot_resolution.py -v`（`4/4 OK`）、V-05 回归（`compare 010`/`027`/`030`/`032`/`038`/`039`、`test_dsh_011_verify_contract.py` `4/4 OK`）、纯净扫描与 `wt-guard`（`clean`），提交干净基线 `8cbf0a5d475ae6a178eab2faab82c9d5e97ca272`。
- **T-06**（已完成）：独立只读 `self` 复审 subagent 核查提交 `8cbf0a5d`，一次性返回 `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 2`）。
- **T-07**（已完成）：产出正式复审 [040-dsh-app-boot-resolution.md](../../reviews/040-dsh-app-boot-resolution.md) 与交付报告 [040-dsh-app-boot-resolution.md](../../reports/040-dsh-app-boot-resolution.md)，更新 `docs/designs/014-native-harness.md` 与 `docs/roadmaps/native-harness.md`，归档本计划书并经 `wt-guard` + `rebase main` + `wt-guard` + `--ff-only` 合回并复验 `main`。
