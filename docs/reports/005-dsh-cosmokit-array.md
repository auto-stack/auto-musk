# PLAN-005 交付报告 · CosmoKit 数组集合、稀疏槽与原地删除

> 2026-12-13。[归档 Plan](../plans/archived/005-dsh-cosmokit-array.md) · [独立复审](../reviews/005-dsh-cosmokit-array.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md) · [符号映射](../../upstream/maps/vendor/cosmokit/src/array.toml)

## 交付范围

- **纯 Auto 原生模块**：[`vendor/cosmokit/src/array.at`](../../vendor/cosmokit/src/array.at)（155 行）与向后兼容扩展后的 [`vendor/cosmokit/src/misc.at`](../../vendor/cosmokit/src/misc.at)（1381 行），全程 **零手写 Rust/FFI 代码**（无 `use.rs` / `extern "C"`），完整实现 `vendor/cosmokit/src/array.ts` 全部 7 项导出：
  - `contain`（`array2.every` 跳过稀疏空槽，`array1.includes` 将空槽视为 `undefined` 并采用 SameValueZero）；
  - `intersection` 与 `difference`（跳过左数组稀疏空槽，保留左数组顺序与重复项）；
  - `array_union`（因 `union` 为 Auto 保留关键字，按先左后右顺序去重并将空槽作为 `undefined` 迭代，同时遵循 ES `Set` 将 `-0` 规范化为 `+0`）；
  - `deduplicate`（按首次插入顺序去重并规范化 `-0 -> +0`）；
  - `remove`（严格 `indexOf`：跳过空槽、`NaN !== NaN`、`-0 === +0`，命中首个索引原地 `splice(idx, 1)` 移动剩余元素与空洞、更新长度并清空尾槽；可空/非数组返回 `false`；冻结数组未命中返回 `false`、命中抛出 `TypeError`）；
  - `make_array`（直接复用 `misc.make_array_from_nullable`，保持 `PLAN-003` 调用入口并保留已有数组引用与独立空数组实例化）。
- **共享 `JsVal` 增量（`misc.at`）**：新增 `JS_NAN`、`JS_NEG_ZERO`、`JS_HOLE` 标签、`of_nan` / `of_neg_zero` / `of_hole` / `of_sparse_array`、`arr_push_hole` / `arr_has_slot` / `arr_get_raw_slot` / `arr_delete_slot` / `arr_splice_remove_one` / `share`，以及可供 `PLAN-009` 复用的 `js_same_value_zero` / `js_strict_equal`。
- **跨模块消费与差分测试**：
  - `vendor/cosmokit/tests/array_consumer.at`（19 行）：`pub use array.*` 重导出并提供真实产品调用辅助 `remove_via_consumer` 与 `normalize_via_consumer`。
  - `vendor/cosmokit/tests/array.spec.at`（326 行）：4 组用例（6 步 `TRACE|{...}` 事件流），显式编码 `num:NaN`、`num:-0`、`int:0`、`bool:false`、`hole` 与 `obj#<id>`，避免 JSON 隐式折叠 `NaN`/`-0`/`undefined`/空槽。
  - `tools/dsh/probes/cosmokit-array-types.ts`（`tsc --noEmit --strict` 正反类型校验）与 `tools/dsh/probes/cosmokit-array.ts`（直接运行未改动 RC `vendor/cosmokit/src/array.ts`）。
- **验证器与锁依赖边**：
  - `upstream/dsh.lock`（新增 `[leaves."005"]` 含 `expected_static_imports = ["./misc.ts"]`、`depends_on = ["003"]`）与 `upstream/maps/vendor/cosmokit/src/array.toml`；
  - `tools/dsh/verify.py`：在 `check_source` 强制校验非叶子依赖的 `expected_static_imports` 与 `depends_on` 路径解析（篡改 `003` 的 `source` 将直接拦截 `005`）；扩展 `PlanSpec.ts_node_flags` 与 `PLAN_SPECS["005"]`，并将 TS 探针执行路由统一为按 `spec.probe_rel` 派发；
  - `tests/test_dsh_001_deque.py`：按 PLAN-005 §5.4 更新为校验 R1 必备集 `{"001", "002", "003", "004"}` 加 `dsh.lock` 已登记清单一致性；新增 `tests/test_dsh_005_cosmokit_array.py`（7 项测试，含来源/依赖边/删除符号负控与 2 项代码突变负控）。
- **设计同步与路线更新**：更新 `docs/designs/014-native-harness.md` §2.1（`SD-01`）及 `docs/roadmaps/native-harness.md`（R2-A 第 1 行标记完成）。

## 工具链与上游状态

- 本片 **未改动 `D:/autostack/auto-lang`**（`auto-lang` 主干保持 `0cb8d64222`，全部功能纯 Auto 实现）。
- 编译工具链：`auto 0.1.0+v0.6-pre-1277-legacy-retire-41-g9e60b40-dirty`（`AUTO_ACE_RUST=ace`，`a2r_dispatches = 1, legacy_dispatches = 0`），`rustc 1.98.0 (88d9e12ae 2026-08-18)`，`node v25.2.1`，`pnpm 11.6.0`。

## 提交记录（`plan-005-dev`）

| 提交 | 内容 |
|---|---|
| `b114df7` | 实现纯 Auto `array.at`、`misc.at` 稀疏槽/`NaN`/`-0` 与比较扩展、`array_consumer.at`、`array.spec.at`、`dsh.lock` / `array.toml`、TS 运行与类型探针、`verify.py` 依赖边检验与通用探针派发、`test_dsh_001_deque.py` / `test_dsh_005_cosmokit_array.py`、`SD-01` 与 Plan 进度（13 files, +1356/-17） |
| 后续文档提交 | `T-05` 独立复审报告（`docs/reviews/005-dsh-cosmokit-array.md`）、本交付报告、`docs/roadmaps/native-harness.md` 回标与归档 `docs/plans/archived/005-dsh-cosmokit-array.md` |

## 验收判据与复审结果

| 判据 | 结论 | 实测依据 |
|---|---|---|
| AC-01 七个导出类型、分支与顺序 | 达成 | `compare 005` 中 `tsc` 正反类型探针通过，`[3,1,1,2]` 与 `[1,3]` 的包含/交/差/并/去重与空集合、对象引用身份在 4 组 6 步轨迹与 RC 全同（`first_diff=null`） |
| AC-02 稀疏槽、相等性与原地修改 | 达成 | `NaN`/`-0`、`Array(1)` vs `[undefined]`、`1` vs `'1'`、`false` vs `0`、共享别名首个命中删除并保持空槽移动与尾槽清理、冻结数组命中拒写及 `null`/`undefined` 返回均逐一与 RC 一致 |
| AC-03 既有入口、R1 回归与负控 | 达成 | `verify.py check-source 005` 验证 `./misc.ts` → `003` 依赖边；篡改 `003` 来源、删符号、错版本、全部删除变体、`indexOf` 替代 `includes` 变体全被拦截；`test_dsh_001_deque.py` 8/8 通过（且独立证实缺 R1 项仍会失败） |
| AC-04 独立复审与线性落地 | 达成 | 独立复审 `T-05`（`reviewed_commit: b114df74015a730270e723a399183e5216308a39`）`outcome: pass`，0 阻塞项；独立稀疏槽+同形对象别名探针通过；rebase + `wt-guard` + `--ff-only` 落地主干后重跑 `005` 及 `001`～`004` 全量通过 |

## 实测命令

独立复审（`b114df7`）及主干落地（`main`）均完整运行以下检查并全部通过：

1. `python -B tools/dsh/verify.py check-source 005 --repo D:/github/deepseek-harness` -> `check-source PASS plan=005 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=7`
2. `python -B tools/dsh/verify.py compare 005 --repo D:/github/deepseek-harness` -> `compare PASS plan=005 vitest=skip(probe) auto_cases=4 traces=6`（`exits.type_probe=0`、`a2r` 单派发、`legacy_dispatches=0`、`first_diff=null`）
3. `python -B -m unittest -v tests/test_dsh_005_cosmokit_array.py` -> `Ran 7 tests ... OK`
4. `python -B -m unittest -v tests/test_dsh_001_deque.py` -> `Ran 8 tests ... OK`（覆盖 `compare 001`）
5. `python -B tools/dsh/verify.py compare 004 --repo D:/github/deepseek-harness` -> `compare PASS plan=004 vitest=1/1 auto_cases=5 traces=8`
6. `python -B tools/dsh/verify.py compare 003 --repo D:/github/deepseek-harness` -> `compare PASS plan=003 vitest=skip(probe) auto_cases=5 traces=25`
7. `python -B tools/dsh/verify.py compare 002 --repo D:/github/deepseek-harness` -> `compare PASS plan=002 vitest=2/2 auto_cases=5 traces=16`
8. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-005/auto-musk` -> `wt-guard: clean`
