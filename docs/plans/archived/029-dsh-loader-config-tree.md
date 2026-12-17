---
plan_id: PLAN-029
status: completed
feature_name: Loader 配置组、隔离作用域、节点 Entry 与装配树
author: [Antigravity]
created_at: 2026-12-17
updated_at: 2026-12-17
plan_revision: 1
current_step: 7
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-029 · Loader 配置组、隔离作用域、节点 Entry 与装配树

## 0. 变更摘要

R3-A 第二片，前置为 `PLAN-028`（`vendor/loader/src/config/{utils,diff}.ts` -> `config_utils.at` / `config_diff.at`，11/11 Vitest + 4 项单测已在 `main` `a1375a7` 落地复验通过）。本计划以纯 Auto 原生完成 `@deepseek-ai/cordis-plugin-loader` 的 4 文件同包运行时强连通分量（`entry.ts` / `group.ts` / `isolate.ts` / `tree.ts`），以无环共享核 `vendor/loader/src/config_runtime.at` + 4 个 `pub use` 门面避开同包循环导入，并延后 `index.ts` / `resolve.ts`（含 Node `fs`/`path`/`url` 与 `internal.ts` 模块加载器）至 `PLAN-030` 闭环全包。

## 1. 目标

- 对 `@deepseek-ai/cordis` (`vendor/cordis/src/runtime.at`) 仅作窄方法补充（不修改 `vendor/cordis/src/index.at` 28 项桶合同）：`ReflectService.store`、`ReflectService.notify_filtered`、`Fiber.check_impl`、`Fiber.inject_obj`、`Fiber.runtime_obj`、`Fiber.inertia`。
- 在 `vendor/loader/src/` 新增无环共享核 `config_runtime.at` 及 4 个纯 `pub use` 门面（`config_entry.at`、`config_group.at`、`config_isolate.at`、`config_tree.at`），保持零 `use.rs`、零 `extern "C"`，全部跨包运行时导入严格经 `cosmokit.index.*` / `cordis.index.*`：
  - `entry.ts`：`takeEntries`、`sortKeys`、`EntryOptions`、`Entry`（`Entry.key`、`id` 层级前缀、`disabled` 与 `!!js` 求值/`group: true` 免禁用、`update` 与 `volatileOnly`/`_commitVolatile` 热提交及失败隔离事件派发、`init`/`_init`/`refresh`/`getOuterStack`、`loader/partial-dispose` 与 `loader/patch-context`）。
  - `group.ts`：`EntryGroup`（`EntryGroup.key`、`create`、`unlink`、`remove`、`update`、`stop`）与 `Group` 插件（`static initial = []`、`static [EntryGroup.key] = true`、`internal/update`、`[Service.init]`）。
  - `tree.ts`：`EntryChange`、`members`、`EntryTree`（`sep = ':'`、`entries`、`getTasks`、`await`、`ensureId`、`resolve`、`resolveGroup`、`create`、`remove`、`update` 同树移动与跨树冲突检查及双 `commit`、`import` 含 `cordis:` 内置名与可插拔 `resolve`/`internal` 钩子）。
  - `isolate.ts`：`swap`、`Realm`、`LocalRealm`、`GlobalRealm` 与 `isolate(ctx)`（`loader/entry-init`、7 步 `loader/patch-context` 服务迁移/过滤通知/`intercept` 切换与清理、`loader/partial-dispose` 跨实例 `GlobalRealm` 垃圾回收）。
- 扩展 `upstream/dsh.lock`（`[leaves."029"]` 含 `scc_shared_targets`、`scc_deferred_sources` 与 3 项 `scc_peer_sources`）、`tools/dsh/verify.py`（`PLAN_SPECS["029"]`）、新增 4 份 TOML 映射、双端探针 `tools/dsh/probes/loader-config-tree{,-types}.ts`、`vendor/loader/tests/config_tree.spec.at` 与 `tests/test_dsh_029_loader_config_tree.py`。

## 2. 架构方案

1. **SCC 拆核与桶合同兼容**：复制 Cordis R2-C 成功模式，由 `config_runtime.at` 持有互递归状态表与业务逻辑，4 个 `config_{entry,group,isolate,tree}.at` 通过 `pub use config_runtime.*` 精确暴露对应上游模块符号，`027` 已有 `verify_barrel_reexports` 与 `cordis/src/index.at` 保持 100% 不变。
2. **异步与异常对齐**：完整复刻 `Entry._commitVolatile` 的同步配置解析错误隔离（不中止调用方）、`FiberState.ACTIVE` + `equalExceptVolatile` 判定、本地过滤事件 `loader/volatile-update`（带 listener 异常隔离），以及 `isolate` 的 `Reflect.store` 隔离符号迁移与精确过滤 `notify`。
3. **验证闭环**：4 案 8 步双端轨迹对照 + `tsc`/Auto 跨包正反例 + 4 项语义变异负控 + `010`/`026`/`027`/`028`/`011` 回归。

## 3. 技术栈

Windows x64、Auto 原生 A2R（`auto.exe` + `AUTO_ACE_RUST="ace"`）、Python 3.11+（`python -B`）与固定 RC 的 Node/TypeScript（`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`）。工作树为标准 `git worktree`（`D:/autostack/.wt/musk-029/auto-musk`），零 junction/symlink。

## 4. 需求分析与背景调查

[设计 014](../../designs/014-native-harness.md) · [执行路线](../../roadmaps/native-harness.md) · [PLAN-028 交付报告](../../reports/028-dsh-loader-config-diff.md) · 冻结源码 `9c2670d3bce5275e0d1610272958121af87787bb`：
- `vendor/loader/src/config/entry.ts`（239 行，blob `b73c116d3fc0e18b0ea47284298e72e60c9b8c55`）
- `vendor/loader/src/config/group.ts`（89 行，blob `448f3a35886a3302c285a09e308d6d24638579b5`）
- `vendor/loader/src/config/isolate.ts`（176 行，blob `43747992cef8db4fac468b72eda12901b4d2f671`）
- `vendor/loader/src/config/tree.ts`（205 行，blob `5b5648f576d687c499cff124d744a79121cb9bd6`）

## 5. 详细设计

- 更新：`docs/roadmaps/native-harness.md`、`vendor/cordis/src/runtime.at`、`upstream/dsh.lock`（`[leaves."029"]`）、`tools/dsh/verify.py`（`PLAN_SPECS["029"]`）。
- 新增：`docs/plans/029-dsh-loader-config-tree.md`、`vendor/loader/src/config_{runtime,entry,group,isolate,tree}.at`、`vendor/loader/tests/config_tree.spec.at`、`upstream/maps/vendor/loader/src/config/{entry,group,isolate,tree}.toml`、`tools/dsh/probes/loader-config-tree{,-types}.ts`、`tests/test_dsh_029_loader_config_tree.py`。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：合入时登记 `PLAN-029` 的 4 文件映射与双端轨迹、变异负控与回归结果，并更新路线状态为已完成。

## 6. 测试设计

```powershell
python -B tools/dsh/verify.py check-source 029 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 029 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_029_loader_config_tree.py
```

- V-01 `Entry` & `EntryGroup`：`sortKeys`、层级 `id`、继承与 `!!js` `disabled`（及 `group: true` 例外）、`EntryGroup.create`/`update`/`remove`/`stop` 与 `Group` 插件生命周期。
- V-02 `EntryTree` & 移动语义：`ensureId`、`resolve`/`resolveGroup` 报错、同树 `update` 重排/`from` 记录、跨树移动双向 `commit`、同名目标树冲突拦截、`remove` 删后释放顺序。
- V-03 Volatile 热更新与异常隔离：`FiberState.ACTIVE` + `equalExceptVolatile` 零重启更新 `Volatile` 引用与单次 `loader/volatile-update`（含 `Context` receiver 与精确 `paths`）、无变化不触发、无效候选保持原值并记 warn、普通字段变更触发重启、监听器抛错隔离。
- V-04 `isolate` 隔离与 `GlobalRealm` 回收：`LocalRealm`/`GlobalRealm` 符号命名、`swap` 属性置换、7 步 `patch-context`（`reflect.store` 服务迁移、`notify` 过滤函数精准性、`intercept` 原型切换、`delims` 清理）与 `partial-dispose` 引用计数式回收；含 `tsc`/Auto 正反例及 4 项变异负控。
- V-05 回归：`check-source` 与 `compare`（`010`/`026`/`027`/`028`/`029`）及 `tests/test_dsh_011_verify_contract.py`。

## 7. 验收标准

- AC-01 纯 Auto（零 `use.rs`/零 `extern "C"`/全经 `*.index.*` 导入），`check-source 029` 通过且不破坏 `027`/`028`。
- AC-02 `compare 029` 双端 4 案 8 步轨迹完全一致（`first_diff=None`、`engine="a2r"`、`legacy_dispatches=0`、`ALL_SPEC_PASS|4`）。
- AC-03 `tests/test_dsh_029_loader_config_tree.py` 4 项单测与 V-05 回归全绿。
- AC-04 `T-06` 独立复审通过（`blocking_findings: 0`）并完成 `T-07` 报告、SD-01、归档、`--ff-only` 合入清理与主分支复验。

## 8. 执行步骤

- [x] **T-01**: 建立 `musk-029` worktree、编写 `docs/plans/029-dsh-loader-config-tree.md` 并更新路线状态
- [x] **T-02**: 在 `vendor/cordis/src/runtime.at` 补充窄访问器，并实现 `config_runtime.at` 与 4 个 `config_{entry,group,isolate,tree}.at` 门面
- [x] **T-03**: 扩展 `upstream/dsh.lock` 与 `tools/dsh/verify.py`，编写 4 份 TOML 映射、双端探针、`config_tree.spec.at` 与 `test_dsh_029_loader_config_tree.py`
- [x] **T-04**: 运行 `check-source 029`、`compare 029` 与全套单测修复至全绿
- [x] **T-05**: 运行 V-05 回归、`wt-guard` 与纯净性检查，提交 `plan-029-dev` 基线
- [x] **T-06**: 执行独立复审并产出 `docs/reviews/029-dsh-loader-config-tree.md`（`blocking_findings: 0`）
- [x] **T-07**: 产出交付报告、更新 SD-01/Roadmap、归档计划、`wt-guard` + `rebase` + `--ff-only` 合入清理及主分支复验

## 9. 执行与验证记录

- `check-source 029`: PASS (`commit=9c2670d3bce5`, `manifests=397`, `vendor=9`, `symbols=15`)
- `compare 029`: PASS (`vitest=skip(probe)`, `auto_cases=4`, `traces=8`, `bin_sha256=60906252bb892f4f` / 复审重放 `9d93c15ca37f4050`, `first_diff=None`, `engine=a2r`, `legacy_dispatches=0`, `ALL_SPEC_PASS|4`)
- `python -B -m unittest -v tests/test_dsh_029_loader_config_tree.py`: 4/4 OK in `638.213s` / 复审 `578.428s`（含 4 项语义变异负控与 TS/Auto 跨包正反例）
- V-05 回归：
  - `010`: `check-source PASS` (`symbols=41`), `compare PASS` (`auto_cases=4`, `traces=4`, `bin_sha256=7e311ec1c09bc076`)
  - `026`: `check-source PASS` (`symbols=8`), `compare PASS` (`vitest=12/12`, `auto_cases=4`, `traces=8`, `bin_sha256=2d073f95dcc992ef`)
  - `027`: `check-source PASS` (`symbols=37`), `compare PASS` (`auto_cases=4`, `traces=8`, `bin_sha256=6f50493fd3d69df9`)
  - `028`: `check-source PASS` (`symbols=8`), `compare PASS` (`vitest=11/11`, `auto_cases=4`, `traces=8`, `bin_sha256=995895c1327c6c19`)
  - `tests/test_dsh_011_verify_contract.py`: 4/4 OK in `126.893s`
- 独立复审（两轮）：
  - 第 1 轮（`9e907f8`）检出 `Entry.init()` 阻塞 `fiber.await_settled()` 与 `_initTask` 拒绝吞并并已修复（`e0ad925`）。
  - 第 2 轮（`e0ad925`）`outcome: pass`，`blocking_findings: 0`，外部 `$env:TEMP` 消费者实测 `CREATE_RESOLVED_WHILE_APPLY_PENDING=true TASKS_BEFORE=1 TASKS_AFTER=0 BAD_STATE=2 BAD_REJECTED=true`。
- 纯净性与 worktree 守护：`PURITY_OK 8`（零 `use.rs`、零 `extern "C"`、全部跨包导入经 `<pkg>.index.*`）；`wt-guard.ps1` 输出 `clean`
