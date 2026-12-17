---
plan_id: PLAN-030
status: in_progress
feature_name: Loader 解析器、内置适配、入口桶与 Group 包
author: [Antigravity]
created_at: 2026-12-17
updated_at: 2026-12-17
plan_revision: 1
current_step: 5
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-030 · Loader 解析器、内置适配、入口桶与 Group 包

## 0. 变更摘要

R3-A 第三片，前置为 `PLAN-029`（`vendor/loader/src/config/{entry,group,isolate,tree}.ts` -> `config_runtime.at` 与 4 门面，已于 `main` `f87f0c5` 落地复验通过）。本计划以纯 Auto 原生完成 `@deepseek-ai/cordis-plugin-loader` 余下 3 个入口/宿主文件（`resolve.ts`、`internal.ts`、`index.ts`）与 `@deepseek-ai/cordis-plugin-group`（`vendor/group/src/index.ts`），闭环 `loader` 9/9 与 `group` 1/1，并对接固定 RC 测试 `scripts/cordis-loader-resolve.spec.ts`（5 项 Vitest）。

## 1. 目标

- 新增纯 Auto `vendor/loader/src/resolve.at`（镜像 `vendor/loader/src/resolve.ts`）：`HELPER_GITIGNORE`、`HELPER_RESOLVE_MJS`、`find_scope`、`resolve_scope`、`create_resolve` 含 `cache[scope]` 并发复用及只读/非 file 回退语义（与可控纯 Auto 虚拟 FS/解析测试钩子）。
- 新增纯 Auto `vendor/loader/src/internal.at`（镜像 `vendor/loader/src/internal.ts`）：`ModulePhase`（`SOURCE = 1`, `EVALUATION = 2`）、`ResolveResult` / `LoadResult` / `ModuleRequest` 类型与 `ModuleLoader`（`classify_module_loader` 按 `getOrCreateModuleJob`/`getModuleJobForImport` 方法判定 `'v2'`/`'v1'`/`undefined`，`from_internal` / `from_internal_with` 含 `_cachedLoader` 单例缓存）。
- 新增纯 Auto `vendor/loader/src/index.at`（镜像 `vendor/loader/src/index.ts`）：完整重导出 6 个上游桶模块（`config_entry`、`config_group`、`config_isolate`、`config_tree`、`config_utils`、`internal`），实现 `Loader` 服务（`baseUrl`、`Service.tracker`、`ctx.reflect.provide('loader', ..., this[Service.check])`、`internal/config` 表达式插值、`internal/commit` simplify+提交、`internal/update` reload 日志、`internal/plugin` 8 种自销毁过滤分支、`ctx.plugin(isolate)`、`showLog`/`locate`/`exit`/`unwrapExports`）。
- 新增独立纯 Auto 包 `vendor/group/`（[`pac.at`](../../vendor/group/pac.at) 声明 `cosmokit`/`schemastery`/`cordis`/`loader` 依赖与 [`src/index.at`](../../vendor/group/src/index.at) 重导出 `loader.index.Group`），提取 `upstream/licenses/group-LICENSE`。
- 更新 `upstream/dsh.lock`（`[leaves."030"]`）、4 份 TOML 映射、`tools/dsh/verify.py`（`PLAN_SPECS["030"]`）、双端探针 `tools/dsh/probes/loader-index-group{,-types}.ts`、`vendor/loader/tests/loader_index_group.spec.at` 与 `tests/test_dsh_030_loader_index_group.py`。

## 2. 架构方案

1. **纯 Auto 边界与可测性**：保持零 `use.rs`、零 `extern "C"`，跨包导入严格经 `<pkg>.index.*`。Node ESM host（`import.meta.resolve` 辅助文件与 `node-addon-require-builtin`/`--expose-internals`）无法在纯 Auto 无 Node 运行时直接调用的部分，如实记录于 `resolve.toml`/`internal.toml` `[gaps]`，并将作用域查找、目录回溯、缓存复用、只读/非 file 回退及 `v1`/`v2`/unknown/`Node<22` 分类逻辑完整实现为可注入、可双端对照的纯 Auto 函数。
2. **复用 `PLAN-029` `EntryTree`/`Group`/`isolate` 内核**：`Loader` 基于 `EntryTree` 并挂载 4 个 `internal/*` 事件钩子、提供 `'loader'` 服务，以及对 `Group`、`Entry`、`isolate` 的协同生命周期（包含 `inject: { loader: { await: true } }` 拦截检查）。

## 3. 技术栈

Windows x64、Auto 原生 A2R（`auto.exe` + `AUTO_ACE_RUST="ace"`）、Python 3.11+（`python -B`）与固定 RC 的 Node/TypeScript（`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`）。工作树为 `D:/autostack/.wt/musk-030/auto-musk`（分支 `plan-030-dev`），零 junction/symlink。

## 4. 需求分析与背景调查

[设计 014](../../designs/014-native-harness.md) · [执行路线](../../roadmaps/native-harness.md) · [PLAN-029 交付报告](../../reports/029-dsh-loader-config-tree.md) · 冻结源码 `9c2670d3bce5275e0d1610272958121af87787bb`：
- `vendor/loader/src/resolve.ts`（67 行，blob `6d5aadcf8beb56c883f955d287fd2326152a34ce`）
- `vendor/loader/src/internal.ts`（127 行，blob `322fbceb6aaa5df3cbad9d6b32043870bd810802`）
- `vendor/loader/src/index.ts`（182 行，blob `ac575274558d6f3b4eeba4c9ad41d4256f4cb942`）
- `vendor/group/src/index.ts`（2 行，blob `cf273741597ed234a8a0b51d7e707c42c79963ac`）
- `scripts/cordis-loader-resolve.spec.ts`（5 项 Vitest，blob `44febb061d2e8216bbfff3fbe2fa78ed748e0e59`）

## 5. 详细设计

- 更新：`docs/roadmaps/native-harness.md`、`vendor/loader/src/config_runtime.at`（如需窄导出辅助函数且保持 `029` 零回归）、`upstream/dsh.lock`（`[leaves."030"]`）、`tools/dsh/verify.py`（`PLAN_SPECS["030"]`）。
- 新增：`docs/plans/030-dsh-loader-index-group.md`、`upstream/licenses/group-LICENSE`、`vendor/loader/src/{resolve,internal,index}.at`、`vendor/group/{pac.at,src/index.at}`、`vendor/loader/tests/loader_index_group.spec.at`、`upstream/maps/vendor/loader/src/{resolve,internal,index}.toml`、`upstream/maps/vendor/group/src/index.toml`、`tools/dsh/probes/loader-index-group{,-types}.ts`、`tests/test_dsh_030_loader_index_group.py`。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：合入时登记 `PLAN-030` 4 文件映射与双端轨迹、5/5 Vitest、变异负控与回归结果，并更新路线状态为已完成。

## 6. 测试设计

```powershell
python -B tools/dsh/verify.py check-source 030 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 030 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_030_loader_index_group.py
```

- V-01 `Loader` 基础与 `group` 重导出：`baseUrl`、`ctx.loader`、`Service.tracker`、`unwrapExports`（null/undefined/plain/default/`__esModule`）、`locate`（entry/child/root）、`showLog`、`group.Group` 同等身份。
- V-02 `internal/{config,commit,update}` 与 `Loader[Service.check]`：叶子插值 vs `Group` 保留表达式 vs 子插件、`simplify` + `commit`、`reload` 日志与 `inject: { loader: { await: true } }` 阻塞就绪直到异步条目纤维 `inertia` 任务解决。
- V-03 `internal/plugin` 8 种自销毁过滤分支（仅真正自销毁写出 `disabled: true`；child/HMR/`remove`/disabled/`UNLOADING`/tree dispose 均不写出）+ `Loader`/`Group` 端到端 Volatile 热更新与监听隔离。
- V-04 `resolve`（`findScope`/`resolveScope`/`createResolve` 缓存与只读/非 file 回退）与 `internal`（`ModulePhase`、`ModuleLoader` v1/v2/unknown/Node<22 判定与缓存），含 4 项变异负控及 `tsc`/Auto 跨包正反例。
- V-05 回归：`check-source` + `compare`（`010`/`027`/`028`/`029`）及 `tests/test_dsh_011_verify_contract.py`。

## 7. 验收标准

- AC-01 纯 Auto（零 `use.rs`/零 `extern "C"`/全经 `*.index.*` 导入），`check-source 030` 通过。
- AC-02 `compare 030` 跑通 RC `cordis-loader-resolve.spec.ts` `5/5` + 双端 4 案 8 步轨迹全同（`first_diff=None`、`engine="a2r"`、`legacy_dispatches=0`、`ALL_SPEC_PASS|4`）。
- AC-03 `tests/test_dsh_030_loader_index_group.py` 4/4 与 V-05 回归全绿。
- AC-04 `T-06` 独立复审通过（`blocking_findings: 0`）并完成 `T-07` 报告、SD-01、归档、`--ff-only` 合入清理与主分支复验。

## 8. 执行步骤

- [x] **T-01**: 建立 `musk-030` worktree、提取 `group-LICENSE`、编写 `docs/plans/030-dsh-loader-index-group.md` 并更新路线状态
- [x] **T-02**: 实现 `vendor/loader/src/{resolve,internal,index}.at` 与 `vendor/group/{pac.at,src/index.at}`
- [x] **T-03**: 扩展 `upstream/dsh.lock` 与 `tools/dsh/verify.py`，编写 4 份 TOML 映射、双端探针、`loader_index_group.spec.at` 与 `test_dsh_030_loader_index_group.py`
- [x] **T-04**: 运行 `check-source 030`、`compare 030`（`5/5` Vitest + `8` traces）与全套单测修复至全绿
- [x] **T-05**: 运行 V-05 回归、`wt-guard` 与纯净性检查，提交 `plan-030-dev` 基线
- [ ] **T-06**: 执行独立复审并产出 `docs/reviews/030-dsh-loader-index-group.md`（`blocking_findings: 0`）
- [ ] **T-07**: 产出交付报告、更新 SD-01/Roadmap、归档计划、`wt-guard` + `rebase` + `--ff-only` 合入清理及主分支复验
