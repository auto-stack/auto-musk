---
plan_id: PLAN-036
status: in_progress
feature_name: R3-B 启动前置值与流式 JSON 解析工具包（@deepseek-ai/dsh-util-values）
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

# PLAN-036 · R3-B 启动前置值与流式 JSON 解析工具包（`@deepseek-ai/dsh-util-values`）

## 0. 变更摘要

R3-B 第四片，前置为 `PLAN-010`、`PLAN-022`、`PLAN-027`。本计划以纯 Auto 原生交付 `packages/settings/settings` 等上层包所依赖的 `@deepseek-ai/dsh-util-values`（1 个包、2 个源文件形成同包 2 文件环，对应冻结 RC 合计 102 项 Vitest 原测，Win32/POSIX 零跳过）：
- `packages/util/values/src/index.ts`（blob `b6488245de8b41004e335e1c276c7780d82f3dc9`，271 行；伴随单测 `weak-map-with-values.spec.ts` 3 项）
- `packages/util/values/src/partial-json.ts`（blob `2fd6f7867eed136d7ca3ee558622c435995b4bd0`，666 行；伴随单测 `partial-json.spec.ts` 99 项）

## 1. 目标

- 新增纯 Auto 包 `packages/util/values/`（`pac.at`、`src/{core,partial_json,index}.at`）：
  - `src/core.at`：以无环共享核实现 `JsonValue`、`assert_never`、迭代无损 JSON 校验与独立快照（`is_json_value`/`snapshot_json_value`：拒 `-0`/`NaN`/`Infinity`/环/稀疏数组/额外自有键/Symbol 或非可枚举属性/非原生原型，`snapshot` 支持 `"__proto__"` 自有数据属性与共享非环 DAG）、`deep_equal_json`、`deep_freeze`（跳过活跃 `AbortSignal`）与 `WeakMapWithValues`（弱键映射 + 插入序值列表、`set` 返回自身、等价赋值不重排、`delete`/`clear`）。
  - `src/partial_json.at`：镜像 `LengthReadOptions` 与 `PartialArguments`（`EMPTY`/`from_text`/`from_object`/`is_sealed`/`invalid`/`append`/`settle`/`refresh`/`closed`/`keys`/`has`/`complete`/`string_length`/`string_exceeds`/`text`/`text_prefix`/`value`），含按 chunk 增量扫描、UTF-16 长度与解码、`\"`/`\\`/`\/`/`\b`/`\f`/`\n`/`\r`/`\t`/`\uXXXX` 跨分片转义、仅对已读取答案变更报 `refresh()` 与损坏字段恢复。
  - `src/index.at`：纯 `pub use` 包桶重导出全部公开符号。
- 更新 `upstream/dsh.lock`（`[leaves."036"]` + 1 条 `scc_peer_sources`）、新增 2 份 TOML 映射、扩展 `tools/dsh/verify.py`（`PLAN_SPECS["036"]`）、新增 `tools/dsh/probes/util-values{,-types}.ts`、`packages/util/values/tests/util_values.spec.at` 与 `tests/test_dsh_036_util_values.py`。

## 2. 架构方案

1. **拆解同包 2 文件循环导入**：上游 `index.ts` 与 `partial-json.ts` 互相引用（`partial-json.ts` 导入 `assertNever`/`JsonValue`，`index.ts` 重导出 `PartialArguments`/`LengthReadOptions`）。Auto 侧拆为 `core.at`（定义基础值原语） → `partial_json.at`（依赖 `core.*`） → `index.at`（纯 `pub use` 汇总桶），消除编译环并严格保持包桶契约。
2. **纯 Auto 与精确 UTF-16 语义**：保持零原生绑定，跨包 `use` 仅经 `cosmokit.index.*`、`schemastery.index.*`、`cordis.index.*` 与 `util_values.index.*`。`PartialArguments` 采用 UTF-16 码元切片维持 `stringLength`/`stringExceeds`/`textPrefix` 与 JS 字符串 `length`/代理对完全一致；原型判别利用 `cosmokit` `JsVal.obj_kind()` + 自有可枚举字符串键集合映射（完整登记于 `[gaps]`）。

## 3. 技术栈

Windows x64、Auto 原生 A2R（`auto.exe` + `AUTO_ACE_RUST="ace"`）、Python 3.11+（`python -B`）与冻结 RC 的 Node/TypeScript（`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`）。工作树 `D:/autostack/.wt/musk-036/auto-musk`（分支 `plan-036-dev`），零 junction/symlink。

## 4. 需求分析与背景调查

[设计 014](../designs/014-native-harness.md) · [执行路线](../roadmaps/native-harness.md) · 冻结源码 `9c2670d3bce5275e0d1610272958121af87787bb`：
- `packages/util/values/src/index.ts`（blob `b6488245de8b41004e335e1c276c7780d82f3dc9`；原测 `weak-map-with-values.spec.ts` 3 项）
- `packages/util/values/src/partial-json.ts`（blob `2fd6f7867eed136d7ca3ee558622c435995b4bd0`；原测 `partial-json.spec.ts` 99 项）

## 5. 详细设计

- 更新：`docs/roadmaps/native-harness.md`、`upstream/dsh.lock`（`[leaves."036"]`）、`tools/dsh/verify.py`（`PLAN_SPECS["036"]`）。
- 新增：`docs/plans/036-dsh-util-values.md`、`packages/util/values/` 3 源码文件与测试、2 份 TOML 映射、`tools/dsh/probes/util-values{,-types}.ts`、`tests/test_dsh_036_util_values.py`。

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：合入时登记 `PLAN-036` 1 包 2 文件（`core.at` + `partial_json.at` + `index.at` 拆环）映射、双端轨迹、102/102 Vitest、变异负控与回归结果。

## 6. 测试设计

```powershell
python -B tools/dsh/verify.py check-source 036 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 036 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_036_util_values.py
```

- V-01 无损 JSON 校验、深比较与冻结：`isJsonValue`/`snapshotJsonValue` 对原语、`-0`/`NaN`/`Infinity`、环与共享 DAG、`"__proto__"` 键与稀疏数组处理，`deepEqualJson`（`-0` 等同 `0`），`deepFreeze`（跳过 `AbortSignal`）及 `assertNever`。
- V-02 `WeakMapWithValues` 生命周期：弱键 lookup、插入序 values、同值不重排、换值删除旧值并追加、`delete`/`clear` 及复用。
- V-03 `PartialArguments` 流式字符串与转义：懒扫描、跨分片引号/偶奇反斜杠、`stringLength`（`step`/`offset`）、`stringExceeds`、`text`/`textPrefix`、`\uXXXX`/控制字符与损坏转义保留合法前缀。
- V-04 `PartialArguments` 值/对象与失效恢复：嵌套 `{}`/`[]` 作用域、`value()`、`fromObject`/`fromText`/`EMPTY`/`settle` 引用保持与分歧重建、`refresh()` 已读变更通知、关闭/出错状态、`tsc`/Auto 跨包正反控 + 4 项语义变异负控。
- V-05 回归：`check-source` + `compare`（`010`/`027`/`035`）与 `tests/test_dsh_011_verify_contract.py`。

## 7. 验收标准

- AC-01 纯 Auto（零原生绑定/全经桶入口导入），`check-source 036` 通过。
- AC-02 `compare 036` 跑通 RC 两份 Vitest（合计 `102/102` 通过、`0` pending）与双端 4 案 8 步轨迹全同（`first_diff=None`、`engine="a2r"`、`legacy_dispatches=0`、`ALL_SPEC_PASS|4`）。
- AC-03 `tests/test_dsh_036_util_values.py` 4/4 与 V-05 回归全绿。
- AC-04 `T-06` 独立复审通过（`blocking_findings: 0`）并完成 `T-07` 报告、SD-01、Roadmap 收尾、归档、`--ff-only` 合入清理与主分支复验。

## 8. 执行步骤

- [x] **T-01**: 建立 `musk-036` worktree、编写 `docs/plans/036-dsh-util-values.md` 并更新路线新增 `PLAN-036`
- [ ] **T-02**: 实现纯 Auto `packages/util/values/`（`pac.at`、`src/{core,partial_json,index}.at`）
- [ ] **T-03**: 更新 `upstream/dsh.lock` 与 `tools/dsh/verify.py`（`PLAN_SPECS["036"]`），编写 2 份 TOML 映射、双端探针、`util_values.spec.at` 与 `test_dsh_036_util_values.py`
- [ ] **T-04**: 运行 `check-source 036`、`compare 036`（`102/102` Vitest + `8` traces）与全套单测修复至全绿（`4/4 OK`）
- [ ] **T-05**: 运行 V-05 回归（`010`/`027`/`035`/`011` 全绿）、`wt-guard` 与纯净性检查，提交 `plan-036-dev` 基线
- [ ] **T-06**: 执行独立复审并产出 `docs/reviews/036-dsh-util-values.md`（`VERDICT: PASS`，`blocking_findings: 0`）
- [ ] **T-07**: 产出交付报告、更新 SD-01/Roadmap、归档计划、`wt-guard` + `rebase` + `--ff-only` 合入清理及主分支复验
