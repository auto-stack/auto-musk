# PLAN-029 交付报告 · Loader 配置组、隔离作用域、节点 Entry 与装配树

> 2026-12-17。[归档 Plan](../plans/archived/029-dsh-loader-config-tree.md) · [独立复审](../reviews/029-dsh-loader-config-tree.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r3-a--装配底座loader--group--timer--logger-console--include) · [entry 映射](../../upstream/maps/vendor/loader/src/config/entry.toml) · [group 映射](../../upstream/maps/vendor/loader/src/config/group.toml) · [isolate 映射](../../upstream/maps/vendor/loader/src/config/isolate.toml) · [tree 映射](../../upstream/maps/vendor/loader/src/config/tree.toml)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：
  - `vendor/loader/src/config/entry.ts`（239 行，blob `b73c116d3fc0e18b0ea47284298e72e60c9b8c55`）
  - `vendor/loader/src/config/group.ts`（89 行，blob `448f3a35886a3302c285a09e308d6d24638579b5`）
  - `vendor/loader/src/config/isolate.ts`（176 行，blob `43747992cef8db4fac468b72eda12901b4d2f671`）
  - `vendor/loader/src/config/tree.ts`（205 行，blob `5b5648f576d687c499cff124d744a79121cb9bd6`）
- **上游依赖与 R3-A 位置**：前置 `PLAN-028`（`config/{utils,diff}.ts`）与 `PLAN-027`（`@deepseek-ai/cordis`）。本计划完成 `loader/src/config/` 余下 4 文件同包运行环；`vendor/loader/src/{resolve,internal,index}.ts` 与 `vendor/group/src/index.ts` 已在 `upstream/dsh.lock` 显式登记为 `scc_deferred_sources`，留待下一计划 `PLAN-030` 闭合 `loader` 9/9 与 `group` 1/1。

## 交付范围

- **Cordis 窄运行时补充（[`vendor/cordis/src/runtime.at`](../../vendor/cordis/src/runtime.at)）**：保持 [`vendor/cordis/src/index.at`](../../vendor/cordis/src/index.at) 28 项导出契约完全不变，仅在 `op_provide_disp` 读取动态 `isolate` 键、在 `ReflectService` 补充 `store()` / `notify_filtered(names, filter_fn)`、并在 `Fiber` 补充 `check_impl()` / `inject_obj()` / `runtime_obj()` / `inertia()` / `parent_ctx()` / `entry()` / `set_entry()`；同步重跑 `026`（`12/12` Vitest）与 `027` 验证零回归。
- **SCC 无环共享核与 4 个门面**：
  - [`vendor/loader/src/config_runtime.at`](../../vendor/loader/src/config_runtime.at)：完整实现 `EntryOptions`、`sortKeys` / `takeEntries`、`Entry`（`Entry.key`、层级 `id`、继承与 `!!js` `disabled` 含 `group: true` 免禁用、`update` / `volatileOnly` / `_commitVolatile` 热提交及失败与监听器抛错隔离、非阻塞 `Entry.init()` 与 `_initTask` 拒绝传播、`loader/partial-dispose` 与 `loader/patch-context`）、`EntryGroup` / `Group`（`EntryGroup.key`、`create` / `unlink` / `remove` / `update` 匿名键与旧新并集键顺序 / `stop` 与 `[Service.init]`）、`EntryTree`（`sep = ':'`、`entries` / `getTasks` / `await` / `ensureId` / `resolve` / `resolveGroup`、`update` 同树移组与跨树移动双 `commit` 及同 ID 冲突拦截、`remove` 先删表再停服、`import` `cordis:` 内置名与 `compose_error` 栈合成）及 `isolate` 模块（`swap`、`Realm` / `LocalRealm` / `GlobalRealm`、`loader/entry-init`、7 步 `loader/patch-context` 服务迁移/过滤通知/`intercept` 切换与清理、`loader/partial-dispose` 跨实例 `GlobalRealm` 垃圾回收）。
  - [`config_entry.at`](../../vendor/loader/src/config_entry.at)、[`config_group.at`](../../vendor/loader/src/config_group.at)、[`config_isolate.at`](../../vendor/loader/src/config_isolate.at)、[`config_tree.at`](../../vendor/loader/src/config_tree.at)：纯 `pub use config_runtime.*` 门面导出，消除同包循环导入。
- **验证基础设施、双端探针与测试**：扩展 [`upstream/dsh.lock`](../../upstream/dsh.lock)（`[leaves."029"]`）、[`tools/dsh/verify.py`](../../tools/dsh/verify.py)（`PLAN_SPECS["029"]` 与按计划启用的 `ts_typeprobe_node_types` `@types/node` 支持）、4 份 TOML 符号映射、[`loader-config-tree.ts`](../../tools/dsh/probes/loader-config-tree.ts)、[`loader-config-tree-types.ts`](../../tools/dsh/probes/loader-config-tree-types.ts)、[`config_tree.spec.at`](../../vendor/loader/tests/config_tree.spec.at) 与 [`test_dsh_029_loader_config_tree.py`](../../tests/test_dsh_029_loader_config_tree.py)。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **双端行为对照（TS RC vs Auto A2R）** | [`loader-config-tree.ts`](../../tools/dsh/probes/loader-config-tree.ts) vs [`config_tree.spec.at`](../../vendor/loader/tests/config_tree.spec.at) | **`compare 029` `auto_cases=4, traces=8, first_diff=null`**（`type_probe=0`、`engine="a2r"`、`legacy_dispatches=0`、`bin_sha256=60906252bb892f4f` / 复审重放 `9d93c15ca37f4050`、`ALL_SPEC_PASS\|4`）；覆盖 `sortKeys`/disabled、EntryGroup CRUD/Group 生命周期、`getTasks`/`await`/`badPlugin` 传播、跨树移动冲突、`volatileOnly` 热更新与 listener 隔离、以及 `isolate` 迁移/intercept/Realm GC |
| **来源、单测、变异与外部消费者** | [`test_dsh_029_loader_config_tree.py`](../../tests/test_dsh_029_loader_config_tree.py)、`wt-guard`、外部消费者 | `check-source 029` PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=15`）；`unittest` **`4/4 OK`**（`638.213s` / 复审 `578.428s`，含 4 项语义变异负控与 `tsc`/Auto 跨包正反例）；`wt-guard` `clean`；复审独立 `$env:TEMP` 外部包消费异步 `cordis:slow` 与拒绝传播通过（`CREATE_RESOLVED_WHILE_APPLY_PENDING=true TASKS_BEFORE=1 TASKS_AFTER=0 BAD_STATE=2 BAD_REJECTED=true`） |
| **跨期回归（V-05）** | `010`、`026`、`027`、`028`、`011` | `check-source` + `compare`（`010` 4 traces、`026` `12/12` Vitest + 8 traces、`027` 8 traces、`028` `11/11` Vitest + 8 traces）全 PASS；`test_dsh_011_verify_contract.py` **`4/4 OK`**（`126.893s`） |

## 提交记录（`plan-029-dev`）

| 提交 | 内容 |
|---|---|
| `9e907f8` | `feat(loader): port config entry/group/isolate/tree (PLAN-029)`（18 files；T-06 第 1 轮复审基线） |
| `e0ad925` | `fix(loader): detach Entry.init fiber await and propagate rejections`（3 files；修复 `[B-01]` 非阻塞 `Entry.init()` 与 `_initTask` 拒绝传播，T-06 第 2 轮复审通过 `blocking_findings: 0`） |
| 收尾文档提交 | T-06 独立复审报告（[`029-dsh-loader-config-tree.md`](../reviews/029-dsh-loader-config-tree.md)）、本交付报告、`docs/designs/014-native-harness.md` SD-01、`docs/roadmaps/native-harness.md` 回标与计划归档 [`docs/plans/archived/029-dsh-loader-config-tree.md`](../plans/archived/029-dsh-loader-config-tree.md) |
