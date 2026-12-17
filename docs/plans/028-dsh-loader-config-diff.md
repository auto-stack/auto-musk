---
plan_id: PLAN-028
status: in_progress
feature_name: Loader 配置表达式求值、插值与 Volatile 原始比较
author: [Antigravity]
created_at: 2026-12-17
updated_at: 2026-12-17
plan_revision: 1
current_step: 1
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals:
  - goal-agent
---

# PLAN-028 · Loader 配置表达式求值、插值与 Volatile 原始比较

## 0. 变更摘要

R3-A 第一片，开启 `R3 · 装配` 阶段。前置为 `PLAN-010`（CosmoKit 桶）、`PLAN-022`（Schemastery Volatile）与 `PLAN-027`（Cordis Service/Index 桶）已全部复审合并落地 `main`（`fe05c5e`）。本计划以纯 Auto 原生完成 `@deepseek-ai/cordis-plugin-loader` 的两个零同包循环根模块：
- `vendor/loader/src/config/utils.ts`（32 行，blob `8e28be0c4c58b716fd99ff869b3f864080a2ff16`）-> `vendor/loader/src/config_utils.at`
- `vendor/loader/src/config/diff.ts`（45 行，blob `e97d53e5adeaa0fce38927a6d3b321148c3b0ab3`）-> `vendor/loader/src/config_diff.at`

并在 `compare 028` 中串联冻结上游 `scripts/loader-config-diff.spec.ts` 全 11 项 Vitest 实测与双端 4 案 8 步轨迹核验。

## 1. 目标

- 新增纯 Auto 包 `vendor/loader`（`pac.at` + `src/config_utils.at` + `src/config_diff.at`），保持零 `use.rs`、零 `extern "C"`，所有跨包运行时导入严格走 `cosmokit.index.*` 与 `schemastery.index.*` 桶路径。
- 逐符号等价实现：
  - `config/utils.ts`：`JsExpr`、`isJsExpr`（严格对齐 `value instanceof Object && '__jsExpr' in value`，支持原型链继承属性、拒绝 `Object.create(null)` 与原始值）、`evaluate`（纯 Auto 确定性作用域表达式求值器，并在 `utils.toml` `[gaps]` 如实披露无运行时 JS `new Function`/`eval` 语句/闭包边界）、`interpolate`（递归求值数组/普通对象里的 `JsExpr` 节点）。
  - `config/diff.ts`：`equalExceptVolatile`（与 `equal_except_volatile` / `equal_except_volatile_schema`）：
    - `isSchemastery`：`schema?.['~standard']?.vendor === 'schemastery'` 与 `k_schema()` 标记兼容，拒绝 `'other'` 或非对象；
    - `isRecord`：`Object.getPrototypeOf(value)` 为 `Object.prototype` 或 `null` 且非 `{ __jsExpr }`、非数组/Date/自定义原型；
    - `equal`：`schema?.meta?.volatile` 短路、非 object/无 `dict`/祖先回边走 `deepEqual(..., true)`、`a ?? schema.meta?.default`、`Object.hasOwn(dict, key)` 保护 `constructor`/`toString`/`__proto__`、`finally` 弹出祖先集合以保障共享 DAG 节点多分支独立重访，全程零输入修改、零回调/校验执行。
- 扩展 `upstream/dsh.lock`（注册 `[leaves."028"]` 含 `scc_peer_sources = ["vendor/loader/src/config/utils.ts"]`）、`tools/dsh/verify.py`（注册 `PLAN_SPECS["028"]`）、新增 `upstream/licenses/loader-LICENSE`、映射 `upstream/maps/vendor/loader/src/config/{utils,diff}.toml`、探针 `tools/dsh/probes/loader-config-diff{,-types}.ts`、`vendor/loader/tests/config_diff.spec.at` 与 `tests/test_dsh_028_loader_config_diff.py`。

## 2. 架构方案

1. **包布局与依赖**：遵循既有所有 Auto 包扁平 `src/*.at` 布局，在 `vendor/loader/pac.at` 声明 `cosmokit`、`schemastery`、`cordis` 依赖。
2. **纯净表达式求值器边界**：Auto A2R 编译为静态 Rust 二进制，不包含动态 `new Function('ctx', 'expr', ...)` JIT；在 `config_utils.at` 实现基于 `JsVal` 与 UTF-16 词法/递归下降的确定性表达式求值器（属性查找、字符串/数字/布尔/null/undefined 字面量、数组/对象下标访问、算术/比较/逻辑/空合并/三元/typeof），并在 `utils.toml` `[gaps]` 如实登记完整边界。
3. **无泄漏祖先栈比较**：`equal_walk` 在遍历键集后先退出循环再统一 `ancestors.remove(ancestors.len() - 1)` 返回结果（无中途 `return` 跳过栈弹出），精确复刻 TypeScript `try { ... } finally { ancestors.delete(schema) }`。

## 3. 技术栈

Windows x64、Auto 原生 A2R（`auto.exe` + `AUTO_ACE_RUST="ace"`）、Python 3.11+（`python -B`）与固定 RC 的 Node/TypeScript（`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`）。工作树仅用标准 `git worktree`（`D:/autostack/.wt/musk-028/auto-musk`），零 junction/symlink。

## 4. 需求分析与背景调查

[设计 014](../../designs/014-native-harness.md) · [执行路线](../../roadmaps/native-harness.md) · 冻结源码：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`：
- `vendor/loader/package.json`（blob `18befd6baff1a547c19c9ad4cc1fc8ff0352c39d`）
- `vendor/loader/LICENSE`（blob `9fdec8c979b135b9433ad31949828f42a8eaa8a6`）
- `vendor/loader/src/config/utils.ts`（32 行，blob `8e28be0c4c58b716fd99ff869b3f864080a2ff16`）
- `vendor/loader/src/config/diff.ts`（45 行，blob `e97d53e5adeaa0fce38927a6d3b321148c3b0ab3`）
- `scripts/loader-config-diff.spec.ts`（89 行，11 项 Vitest 用例，blob `0cd0a3eb508994657a5589fd2ac030071e2448fd`）

## 5. 详细设计

### 文件与接口

- 更新：`docs/roadmaps/native-harness.md`、`upstream/dsh.lock`（新增 `[leaves."028"]`）、`tools/dsh/verify.py`（新增 `PLAN_SPECS["028"]`）。
- 新增：
  - `docs/plans/028-dsh-loader-config-diff.md`
  - `upstream/licenses/loader-LICENSE`
  - `vendor/loader/pac.at`、`vendor/loader/src/config_utils.at`、`vendor/loader/src/config_diff.at`、`vendor/loader/tests/config_diff.spec.at`
  - `upstream/maps/vendor/loader/src/config/utils.toml`、`upstream/maps/vendor/loader/src/config/diff.toml`
  - `tools/dsh/probes/loader-config-diff.ts`、`tools/dsh/probes/loader-config-diff-types.ts`
  - `tests/test_dsh_028_loader_config_diff.py`

### 规范增量

SD-01 · `docs/designs/014-native-harness.md` §2.1：合入时登记 `PLAN-028` 的 `config/utils.ts` 与 `config/diff.ts` 映射、`scripts/loader-config-diff.spec.ts` 11/11 Vitest + 双端 4 案 8 步轨迹结果与 `[gaps]`（无运行时 `new Function`），并更新 `docs/roadmaps/native-harness.md` `PLAN-028` 状态为已完成。

## 6. 测试设计

```powershell
python -B tools/dsh/verify.py check-source 028 --repo D:/github/deepseek-harness
python -B tools/dsh/verify.py compare 028 --repo D:/github/deepseek-harness
python -B -m unittest -v tests/test_dsh_028_loader_config_diff.py
```

- V-01 (`config_utils`)：`isJsExpr`（普通对象、原型链继承属性、带属性数组、`Object.create(null)` 为 false、原始值/null/undefined 为 false）、`evaluate`（上下文属性、点路径、算术、字符串拼接、布尔/三元/空合并、异常输入拒绝）、`interpolate`（多层嵌套对象与数组递归插值、普通值直通）。
- V-02 (`diff` 原测 #1–#3)：冻结原值 + 冻结 `meta`/`dict` + `z.transform` 回调 0 次 + `{ __jsExpr }` volatile 字段不变更原对象；嵌套/整块 object/array/union volatile 与 JSON 往返 schema；普通字段/未知字段/对象默认/父级 `{ __jsExpr }`/`Date`/数组差异保留。
- V-03 (`diff` 原测 #4–#5, #7–#8)：禁用 transform 归一化对比、`~standard.vendor === 'other'` 按原值对比、`undefined` schema 下 `[undefined]` vs `[null]` / `undefined` vs `null` / `Array(1)` vs `['new']`、缺失值（`undefined`/`null`）与 `schema.meta.default` 对齐、父级 `{ __jsExpr }` 即便 `__jsExpr` 字段标为 volatile 仍按原值比较。
- V-04 (`diff` 原测 #6, #9–#11)：递归自引用 schema 保守按原值比较、共享 DAG schema 节点跨兄弟路径独立访问、稀疏数组 `Array(1)` vs `['new']` 双向不相等、`constructor`/`toString`/`__proto__` 同名未知键安全比对、无元数据 JSON 反序列化 schema 节点；外加 TypeScript 与外部 Auto 消费包正反例、4 项变异负控。
- V-05 回归：`010`、`022`、`027` 的 `check-source` 与 `compare`，以及 `tests/test_dsh_011_verify_contract.py`、`tests/test_dsh_027_cordis_service_index.py`。

## 7. 验收标准

- AC-01 `vendor/loader/src/*.at` 零 `use.rs`、零 `extern "C"`，跨包导入全部走 `cosmokit.index.*` / `schemastery.index.*`，`check-source 028` 通过。
- AC-02 `compare 028` 中冻结上游 `scripts/loader-config-diff.spec.ts` `11/11` Vitest 通过，且双端 4 案 8 步轨迹完全一致（`first_diff=None`, `engine="a2r"`, `legacy_dispatches=0`, `ALL_SPEC_PASS|4`）。
- AC-03 `tests/test_dsh_028_loader_config_diff.py` 4 项单测与 V-05 回归全绿。
- AC-04 `T-06` 独立复审通过（`blocking_findings: 0`）并完成 `T-07` 报告、SD-01、归档、`--ff-only` 合入清理与主分支复验。

## 8. 执行步骤

- [x] **T-01**: 建立 `musk-028` worktree、提取 `loader-LICENSE`、更新 `docs/roadmaps/native-harness.md` 并编写 `docs/plans/028-dsh-loader-config-diff.md`
- [x] **T-02**: 实现纯 Auto `vendor/loader/pac.at`、`src/config_utils.at` 与 `src/config_diff.at`
- [x] **T-03**: 扩展 `upstream/dsh.lock` 与 `tools/dsh/verify.py`，编写映射、双端探针、`config_diff.spec.at` 与 `test_dsh_028_loader_config_diff.py`
- [x] **T-04**: 运行 `check-source 028`、`compare 028` 与单测修复至全绿
- [x] **T-05**: 运行 V-05 回归、`wt-guard` 与纯净性检查，提交 `plan-028-dev` 基线
- [ ] **T-06**: 执行独立复审并产出 `docs/reviews/028-dsh-loader-config-diff.md`（`blocking_findings: 0`）
- [ ] **T-07**: 产出交付报告、更新 SD-01/Roadmap、归档计划、`wt-guard` + `rebase` + `--ff-only` 合入清理及主分支复验

## 9. 验证实测记录（T-05）

- `python -B tools/dsh/verify.py check-source 028 --repo D:/github/deepseek-harness`: PASS (`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=8`)
- `python -B tools/dsh/verify.py compare 028 --repo D:/github/deepseek-harness`: PASS (`vitest=11/11 auto_cases=4 traces=8 bin_sha256=25aa1a219327b16e engine=a2r legacy_dispatches=0`)
- `python -B -m unittest -v tests/test_dsh_028_loader_config_diff.py`: `Ran 4 tests in 1065.212s OK`（含 4 项语义变异负控与 TS/Auto 跨包正反例）
- V-05 回归（基线实测）：`check-source` + `compare` (`010` 4 traces / `022` 17/17 Vitest + 7 traces / `027` 8 traces) 全 PASS；`test_dsh_011_verify_contract.py`（4/4 OK）
- 纯净性：`vendor/loader/src/*.at` 与 `tests/config_diff.spec.at` 零 `use.rs`、零 `extern "C"`，全部 `cosmokit` / `schemastery` 导入经 `<pkg>.index.*`；`wt-guard.ps1` 输出 `clean`（零 symlink/junction）
