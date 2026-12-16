---
plan_id: PLAN-024
status: archived
feature_name: Cordis 工具底座、可释放列表、代理追踪与错误栈合成
author: [Codex]
created_at: 2026-12-16
updated_at: 2026-12-16
plan_revision: 1
current_step: 7
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-024 · Cordis 工具底座、可释放列表、代理追踪与错误栈合成

## 0. 变更摘要

R2-C 首片，前置为 `PLAN-010`（CosmoKit 包桶）与 `PLAN-023`（交付交接表）已复审并落地。以纯 Auto 原生移植 `vendor/cordis/src/utils.ts`（262 行）至 `vendor/cordis/src/utils.at`，按需向后兼容扩展 `vendor/cosmokit/src/misc.at` `JsVal` 函数原型/属性支持（不改变现有堆槽位布局与 40 项桶导出表面）。建立 `vendor/cordis/pac.at`、`upstream/licenses/cordis-LICENSE`、映射、双端探针、类型正反例与变异负控，为 `PLAN-025`～`027` 的 6 文件运行时环与 `Service`/`index` 提供全部共享原语。

## 1. 目标

- 建立 `vendor/cordis/pac.at`（仅 `dep "cosmokit"`，零 `use.rs`、零 `extern "C"`），全部消费经 `cosmokit.index` 桶导入。
- 逐符号等价移植 `vendor/cordis/src/utils.ts` 的 12 项运行时导出、`Tracker` 类型及私有协同路径（`withProp`、`createShadow`、`createShadowMethod`、`createTraceable`、`applyTraceable`、`handleError`）。
- 保持 `001`～`023` 全部既有用例（含 `test_dsh_010`、`test_dsh_017` 堆槽位语义与 40 项 CosmoKit 桶契约）零回归。

## 2. 架构方案

1. 在 `vendor/cosmokit/src/misc.at` 为 `JS_FUNC` 补齐自有属性表、原型链读写（`set_proto`/`set_null_proto`）、`func_kind`/`has_func_prototype`/`weak_identity_key` 及内置 `Object.prototype`/`Function.prototype` 哨兵方法；保持 `of_func`/`of_ctor` 不分配容器堆槽位，新增成员全部落在 `JsVal` 上，避免改动 CosmoKit 包级 40 项导出清单。
2. 在 `vendor/cordis/src/utils.at` 落地 `DisposableList`（`sn` 保序表 + tombstones + `weak_identity_key` 末次序号索引）、18 项 `CordisSymbols`、`is_constructor`、`join_prototype`、`is_object`、`get_property_descriptor`、`with_props`/`with_prop`、`get_traceable`/`create_traceable`/`create_shadow`/`create_shadow_method`/`apply_traceable`、`create_callable` 与 `StackInfo`/`build_outer_stack`/`handle_error`/`compose_error`。
3. 通过 `tools/dsh/probes/cordis-utils.ts`、`tools/dsh/probes/cordis-utils-types.ts` 与 `vendor/cordis/tests/utils.spec.at` 做双端同输入轨迹对照与编译期正反验证，再以 `tests/test_dsh_024_cordis_utils.py` 校验来源门禁与变异负控。

## 3. 技术栈

Windows x64、Auto 原生 A2R（`auto.exe`）、Python 3.11+（`python -B`）与固定 RC 的 Node/TypeScript（`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`）。工作树仅用标准 `git worktree`，零 junction/symlink。

## 4. 需求分析与背景调查

[设计 014](../../designs/014-native-harness.md) · [执行路线](../../roadmaps/native-harness.md) · [PLAN-023 交付报告](../../reports/023-dsh-settings-redact.md) · [冻结源码](https://github.com/deepseek-ai/deepseek-harness/blob/9c2670d3bce5275e0d1610272958121af87787bb/vendor/cordis/src/utils.ts)

- 规划基线 `auto-musk` `af186a4`。DSH `dsh-v0.2.2-rc.5` 的 `vendor/cordis/src/utils.ts` blob `07f52e6477b2ecd7cc402c3025468c959cad7271`，`vendor/cordis/package.json` blob `1699637857f8fce16fc107544e0745c162ea8e57`，`vendor/cordis/LICENSE` blob `9fdec8c979b135b9433ad31949828f42a8eaa8a6`。
- `utils.ts` 运行时仅导入 `@deepseek-ai/cosmokit`（`defineProperty`），类型仅导入 `./index.ts`（`Context`, `Service`）。无直接指向 `utils.ts` 的上游 Vitest 单测文件；`scripts/cordis-core-lifecycle.spec.ts` 经完整 `Cordis` 桶间接覆盖并在 `PLAN-026`～`027` 整包签收。

## 5. 详细设计

### 文件与接口

- 新增：`upstream/licenses/cordis-LICENSE`、`vendor/cordis/pac.at`、`vendor/cordis/src/utils.at`、`vendor/cordis/tests/utils.spec.at`、`upstream/maps/vendor/cordis/src/utils.toml`、`tools/dsh/probes/cordis-utils.ts`、`tools/dsh/probes/cordis-utils-types.ts`、`tests/test_dsh_024_cordis_utils.py`。
- 更新：`vendor/cosmokit/src/misc.at`、`upstream/dsh.lock`（新增 `[leaves."024"]`）、`tools/dsh/verify.py`（注册 `PLAN_SPECS["024"]`）、`docs/roadmaps/native-harness.md`。
- 运行时导出对应：`DisposableList`、`Tracker`、`symbols`（`CordisSymbols` + 18 项 `Symbol.for('cordis.*')`）、`is_constructor`、`join_prototype`、`is_object`、`get_property_descriptor`、`get_traceable`、`with_props`、`create_callable`、`compose_error`、`build_outer_stack`。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：合入时登记 `vendor/cordis/src/utils.ts` → `vendor/cordis/src/utils.at` 的符号映射、双端实测范围与 `JsVal` 函数原型/属性支持边界，并更新 `docs/roadmaps/native-harness.md` `PLAN-024` 状态为已完成。

## 6. 测试设计

```powershell
python -B tools/dsh/verify.py check-source 024 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 024 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_024_cordis_utils.py
```

- V-01 `DisposableList` 与 `symbols`：验证同一对象重复 `push` 时 `weak` 指向最后一次 `sn`（`delete(obj)` 只删末尾一次、二次 `delete` 返回 `false`、首条目 disposer 仍生效），验证 `clear()` 逆序返回存活项并清空集合，以及全 18 个 `Symbol.for('cordis.*')` 键名/全局身份一致。
- V-02 `isConstructor`、`isObject` 与 `joinPrototype`、`getPropertyDescriptor`：验证普通函数/类/被代理构造器、箭头/async/generator/async-generator 及原始值判断；验证 `joinPrototype` 在 `Object.prototype` 终止、多层原型链拼接、同层与继承属性描述符（enumerable/writable/configurable/getter）逐项保留。
- V-03 `withProps`、`getTraceable`、`createCallable`：验证 `withProps` 覆盖可读写属性且透传 `'constructor'`、falsy `props` 直返；验证 `getTraceable` 在原始值 / `symbols.shadow` / 无 `tracker` / 带 `tracker` 下的行为，`defSite` vs `useSite` 分离、`symbols.original`/`symbols.caller`/`tracker.property` 读写保护、`associate`（`ctx.foo.bar` -> `ctx['foo.bar']` + `symbols.receiver`）及 `noShadow` 开关与 `symbols.invoke` 可调用转发。
- V-04 `composeError` 与 `buildOuterStack`：验证同步抛错与异步拒绝 thenable 的栈帧拼接、畸形非字符串栈包装、内层对齐位置前连续 ` (<anonymous>)` 折叠与未命中 `innerLines[2]` 时的原错透传；验证 `cordis-utils-types.ts` 与跨包 Auto 消费正反编译例，以及至少 4 项 `compare 024` 变异负控全被拦截。
- V-05 回归 `010`、`023`、`024` 对应 `check-source`、`compare` 与 `test_dsh_010`/`017`/`023`/`024`。

## 7. 验收标准

- AC-01 `vendor/cordis/pac.at` 仅通过 `cosmokit.index` 消费，零 `use.rs`、零 `extern "C"`，且 `010`/`017` 全绿（V-01, V-05）。
- AC-02 `utils.at` 完整对齐 `utils.ts` 全部 12 项运行时导出及 `Tracker` 与私有语义（V-01～V-04）。
- AC-03 TS `tsc` 与 Auto 跨包正反编译例、4 项变异负控与 `compare 024`（`first_diff=None`, `engine="a2r"`, `legacy_dispatches=0`）全过（V-04, V-05）。
- AC-04 `T-06` 独立复审通过（`blocking_findings: 0`）并完成 `T-07` 报告、SD-01、归档与快进合入复验。

## 8. 执行步骤

工作树 `D:/autostack/.wt/musk-024/auto-musk`，分支 `plan-024-dev`。

- [x] T-01 建工作树、复刻 `cordis-LICENSE`、更新路线 R2-C 与编写 `PLAN-024`（owner_stage: work，AC-01）。
- [x] T-02 扩展 `vendor/cosmokit/src/misc.at` `JsVal` 函数属性与原型链支持，并保持 `010`/`017`/`023` 零回归（owner_stage: work，AC-01）。
- [x] T-03 实现 `vendor/cordis/pac.at` 与 `vendor/cordis/src/utils.at`（owner_stage: work，AC-02）。
- [x] T-04 注册 `dsh.lock`、`utils.toml`、`verify.py` 及编写 `cordis-utils.ts`、`cordis-utils-types.ts`、`utils.spec.at` 与 `test_dsh_024_cordis_utils.py`（owner_stage: work，AC-02～03）。
- [x] T-05 执行全量 V-01～V-05 校验、变异负控与跨包正反例测试并固定待审提交（owner_stage: work，AC-01～03）。
- [x] T-06 独立复审（`invoke_subagent` `self`），从 `$env:TEMP` 外部消费者实测 `cordis.utils` 并产出 `docs/reviews/024-dsh-cordis-utils.md`（owner_stage: review，AC-04）。
- [x] T-07 发布交付报告、更新 `014-native-harness.md` §2.1 与路线图、归档 Plan、`wt-guard` + `rebase` + `--ff-only` 合入清理并落地复验 `main`（owner_stage: merge，AC-04）。

## 9. 复审记录

- `T-06` 独立复审（[024-dsh-cordis-utils.md](../../reviews/024-dsh-cordis-utils.md)）已于提交 `da10e54c4b34d0d5008d810d2215d6266c02246a` 通过：`outcome: pass`，`blocking_findings: 0`（含独立重放 `check-source 024/010`、`compare 024` `first_diff=null`、`test_dsh_024_cordis_utils.py` 4/4 OK 及 `$env:TEMP` 外部消费者实测）。
- `T-07` 交付报告：[024-dsh-cordis-utils.md](../../reports/024-dsh-cordis-utils.md)。
