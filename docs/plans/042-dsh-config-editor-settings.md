---
plan_id: PLAN-042
status: in_progress
feature_name: R3-B Config-Editor & Settings (Final R3-B Closing Slice)
author: [Antigravity]
created_at: 2026-12-18
updated_at: 2026-12-18
plan_revision: 2
current_step: 3
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-042 · R3-B Config-Editor 与 Settings 收口（`config-editor` + `settings` 4/4）

## 0. 变更摘要

R3-B 收官第十片（完整闭合 `@deepseek-ai/dsh-config-editor`、`@deepseek-ai/dsh-settings` 4/4 与 R3 装配配置阶段），按冻结基线 `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）以纯 Auto 原生交付最后 4 份源文件（`scc_deferred_sources = []`）：

- 主入口 `packages/settings/settings/src/index.ts`（blob `5e9a9cd59d020b6b2eddc11640bba3702f8007f2`，404L）-> [`packages/settings/settings/src/index.at`](../../packages/settings/settings/src/index.at)（含 `SettingsForms`、`SettingsConflictError`、`applyPathOp`、`cloneJsonShaped`、`mergeLayers` 与完整重导出）
- 3 份 `scc_peer_sources`：
  1. `packages/boot/config-editor/src/index.ts`（blob `8fe686e4784f5dec0a09afa2646cf4f8cdc391e9`，146L；单 `package.json` 文件锁 + `hmr.runExclusive`）-> [`packages/boot/config-editor/src/index.at`](../../packages/boot/config-editor/src/index.at)（`ConfigEditor` 服务、注释保留 YAML 序列编辑、`lastPatchesJson` 幂等重调和跳过、回滚恢复）
  2. `packages/settings/settings/src/types.ts`（blob `2c48cfd5e70265fec0795185cd77ce67acd336b6`，70L）-> [`packages/settings/settings/src/types.at`](../../packages/settings/settings/src/types.at)
  3. `packages/settings/settings/src/schema.ts`（blob `9d84e2e53269bcb1a817cb182562dc54742a683f`，73L）-> [`packages/settings/settings/src/schema.at`](../../packages/settings/settings/src/schema.at)

冻结 RC5（`9c2670d3bce5275e0d1610272958121af87787bb`）对应 4 份 Vitest 规格实测：**`37/37` 通过、`0` 失败、`0` 跳过**：
- `configuration.spec.ts`（25）、`configuration-inheritance.spec.ts`（5）、`editor-failures.spec.ts`（4）、`schema.spec.ts`（3）。（`redact.spec.ts` 的 9 项已由 `PLAN-023` 单独签收。）

## 1. 目标

- **T-02a（共享桶与能效路径最小增量）**：在 [`vendor/include/src/index.at`](../../vendor/include/src/index.at) 补齐 YAML flow 序列/映射及 `*alias`/`&anchor` 解析以支撑配置文件往返；在 [`packages/boot/app-boot/src/index.at`](../../packages/boot/app-boot/src/index.at) 桶重导出 VFS 与测试环境控制辅助；在 [`packages/boot/app-boot/src/profile_resolution_legacy_links.at`](../../packages/boot/app-boot/src/profile_resolution_legacy_links.at) 与 [`vendor/cordis/src/utils.at`](../../vendor/cordis/src/utils.at) 添加不改变语义的快路径（`_vfs_symlink_count` 零符号链接跳过、`vfs_norm`/`vfs_to_slashes`/`vfs_find_exact_norm`、`proxy_get` 与 `get_traceable` 非代理原型逃逸收敛），使 4 案全量运行在默认 Windows 1 MB 栈与默认 `2^24`（`16_777_216`）WU 预算内一次通过。
- **T-02b（纯 Auto 模块交付）**：创建 `packages/boot/config-editor/{pac.at,src/index.at}`，更新 `packages/settings/settings/pac.at` 并交付 `packages/settings/settings/src/{types,schema,index}.at`（严格零 `.rs` / `use.rs` / `extern "C"`，跨包仅经 `.index.*` 桶）。
- **T-03（锁、映射与验证套件）**：更新 [`upstream/dsh.lock`](../../upstream/dsh.lock)（`[leaves."042"]`），新增 4 份 TOML 映射、[`tools/dsh/verify.py`](../../tools/dsh/verify.py)（`PLAN_SPECS["042"]` 及 `PLAN_SPECS["023"].auto_pac_deps`）、双端探针 [`tools/dsh/probes/config-editor-settings.ts`](../../tools/dsh/probes/config-editor-settings.ts) / [`config-editor-settings-types.ts`](../../tools/dsh/probes/config-editor-settings-types.ts)、Auto 用例 [`packages/settings/settings/tests/config_editor_settings.spec.at`](../../packages/settings/settings/tests/config_editor_settings.spec.at)（4 cases × 2 steps = 8 traces）与 [`tests/test_dsh_042_config_editor_settings.py`](../../tests/test_dsh_042_config_editor_settings.py)。

## 2. 验证与收尾

- **T-04 & T-05**：通过 `check-source 042`、`compare 042`（`vitest=37/37`, `pending=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine="a2r"`, `legacy_dispatches=0`）、`unittest tests/test_dsh_042_config_editor_settings.py -v`（4/4 OK）、回归（`compare 023`/`027`/`032`/`041` + `test_dsh_011_verify_contract.py`）、纯净扫描与 `wt-guard.ps1`。
- **T-06 & T-07**：独立只读 `self` 复审 `VERDICT: PASS`（`blocking_findings: 0`），发布复审与交付报告，回标 `docs/designs/014-native-harness.md` 与 `docs/roadmaps/native-harness.md`（收官 R3-B / R3），归档 Plan，`wt-guard` + `rebase main` + `wt-guard` + `--ff-only` 合回并复验 `main`。
