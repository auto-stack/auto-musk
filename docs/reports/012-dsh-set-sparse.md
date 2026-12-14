# PLAN-012 交付报告 · 集合复杂度与稀疏快照对齐

> 2026-12-14。[归档 Plan](../plans/archived/012-dsh-set-sparse.md) · [独立复审](../reviews/012-dsh-set-sparse.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r2-next) · [array 映射](../../upstream/maps/vendor/cosmokit/src/array.toml) · [volatile 映射](../../upstream/maps/vendor/cosmokit/src/volatile.toml)

## 交付范围

- **纯 Auto `O(1)` 均摊分离链接集合索引（[`vendor/cosmokit/src/array.at`](../../vendor/cosmokit/src/array.at)）**：
  - 保留 `contain`、`intersection`、`difference`、`remove`、`make_array` 原 `every`/`filter`/`includes`/`indexOf` 路径，零改变现有稀疏槽与严格/SameValueZero 分支语义。
  - 将 `array_union` 与 `deduplicate` 的 `set_push_unique` 二次扫描替换为 2 的幂分离链接哈希集合 `SvzSet`（平行 `buckets`、`next_slot`、`entry_hashes` + 保序输出数组 `out`；`mut fn add` 与 `mut fn rehash`），并配溢出安全 `svz_hash`（`HASH_MOD = 33554393`，覆盖 `undefined`/`null`/`NaN`/`bool`/`int` 经 `-0 -> +0` 规范化、UTF-16 字符串、全局 vs 唯一 `JsSymbol` 及 `container_id` 对象/数组身份，无调试串判定）。
  - 暴露纯 Auto 观测与强制碰撞接口：`svz_set_reset_stats`、`svz_set_lookups`、`svz_set_comparisons`、`svz_set_set_hash_mask`。
- **纯 Auto 稀疏数组不可变快照与索引键枚举（[`vendor/cosmokit/src/volatile.at`](../../vendor/cosmokit/src/volatile.at) / [`vendor/cosmokit/src/misc.at`](../../vendor/cosmokit/src/misc.at)）**：
  - `snapshot_inner` 对 `JS_ARRAY` 预分配等长 `JsVal.of_sparse_array(n)`，仅对 `value.arr_has_slot(i)` 递归写槽，再调用 `freeze()`；`[undefined, 1]` 仍保持占槽而 `[, 1]` 保留空洞，`volatile_visit` 同步按 `arr_has_slot(i)` 跳过空洞。
  - `misc.at` `JsVal.own_enumerable_string_keys()` 增加 `JS_ARRAY`/`JS_FROZEN_ARRAY` 分支，返回所有占槽下标的字符串键（`[, 1]` 返回 `["1"]`，`[undefined, 1]` 返回 `["0", "1"]`）。
  - 全程零 `use.rs` / `extern "C"` 且未改动 `auto-lang`。
- **探针、映射与反例关闭**：
  - [`tools/dsh/probes/cosmokit-volatile.ts`](../../tools/dsh/probes/cosmokit-volatile.ts) / [`vendor/cosmokit/tests/volatile.spec.at`](../../vendor/cosmokit/tests/volatile.spec.at)（`case_2` step 1 补全稀疏快照、占槽与冻结拒写校验）；[`tools/dsh/probes/cosmokit-array.ts`](../../tools/dsh/probes/cosmokit-array.ts) / [`vendor/cosmokit/tests/array.spec.at`](../../vendor/cosmokit/tests/array.spec.at)（`case_2` step 1 补全 `[NaN, NaN, -0, 0, false, 1, '1', objA, objA, objB]` 等价向量）。
  - [`tests/test_dsh_011_verify_contract.py`](../../tests/test_dsh_011_verify_contract.py)：第 7 项审计反例 `volatile_sparse_hole`（`0 in createVolatile([,1]).get()`）转为 TS 与 Auto 双向 `False` 相等断言。
  - [`tests/test_dsh_012_set_sparse.py`](../../tests/test_dsh_012_set_sparse.py)：4 项正反测试覆及 `V-01`–`V-04`。

## 提交记录（`plan-012-dev`）

| 提交 | 内容 |
|---|---|
| `458663f` | `feat(dsh-012): replace set linear scan with SvzSet and preserve sparse array snapshots`（13 files, +908/-26：`array.at`、`volatile.at`、`misc.at`、`004`/`005` 探针与映射、`test_dsh_011` 第 7 项反例闭环、`test_dsh_012_set_sparse.py`、`SD-01` 与 Plan 状态） |
| 后续文档提交 | `T-06` 独立复审（`docs/reviews/012-dsh-set-sparse.md`）、本交付报告、`docs/roadmaps/native-harness.md` 回标与归档 `docs/plans/archived/012-dsh-set-sparse.md` |

## 验收判据与复审结果

| 判据 | 结论 | 实测依据 |
|---|---|---|
| AC-01 集合操作保序与线性复杂度 | 达成 | `deduplicate(256/512/1024/2048)` 全异序列实测 `(lookups, comparisons)` = `(256,132)`、`(512,242)`、`(1024,572)`、`(2048,1118)`（`c2048/c1024 = 1.95x`，对比二次扫描 `2,096,128`）；恢复单桶退化至 `32640`（`256*255/2`）被 `V-04` 拦截 |
| AC-02 稀疏快照与占槽 `undefined` 区分 | 达成 | `createVolatile([,1])` 与 `[undefined,1]`、`[, ,1, ,2, ,]`、`Array(4)` 及嵌套循环/冻结写拒绝与 Node TS 轨迹零差异；`011` 第 7 项审计反例闭合 |
| AC-03 共享消费者与退化变体可复验 | 达成 | `svz_set_set_hash_mask(0)` 强制全碰撞后结果与顺序全同；独立跨实例 `Symbol.for`/`Symbol(...)`、连续空洞与 3 项 `V-04` 负控全部触发 |
| AC-04 `V-05` 回归、`SD-01` 与独立复审 | 达成 | `check-source` 与 `compare` `004`/`005`/`009`/`010` 全部 `PASS`；`unittest` `004/005/009/010/011/012` `Ran 34 tests in 1508.508s — OK`；`T-06` 独立复审（`458663f7b0a28d3a47ec73fac10b1fedfb7ad808`）`outcome: pass`，`blocking_findings: 0`；主干 `--ff-only` 落地复验通过 |

## 实测命令

1. `python -B tools/dsh/verify.py check-source` & `compare` `004`/`005`/`009`/`010` -> 全部 `PASS`（`004` `vitest=1/1`、`traces=8`；`005` `traces=6`；`009` `vitest=2/2`、`traces=4`；`010` `traces=4`；`first_diff=null`，均走 `a2r`）
2. `python -B -m unittest -v tests/test_dsh_012_set_sparse.py` -> `Ran 4 tests in 132.678s — OK`
3. `python -B -m unittest -v tests/test_dsh_004_cosmokit_volatile.py tests/test_dsh_005_cosmokit_array.py tests/test_dsh_009_cosmokit_clone_equality.py tests/test_dsh_010_cosmokit_index.py tests/test_dsh_011_verify_contract.py tests/test_dsh_012_set_sparse.py` -> `Ran 34 tests in 1508.508s — OK`
4. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-012/auto-musk` -> `wt-guard: clean`
