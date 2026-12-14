# PLAN-017 交付报告 · 包导出、活根所有权与长进程验收

> 2026-12-14。[归档 Plan](../plans/archived/017-dsh-package-lifetime.md) · [独立复审](../reviews/017-dsh-package-lifetime.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r2-next) · [index 映射](../../upstream/maps/vendor/cosmokit/src/index.toml)

## 交付范围

- **包布局实测、40 项运行时桶导出与完整类型导出（[`vendor/cosmokit/pac.at`](../../vendor/cosmokit/pac.at) / [`vendor/cosmokit/src/index.at`](../../vendor/cosmokit/src/index.at)）**：
  - 新增 [`vendor/cosmokit/pac.at`](../../vendor/cosmokit/pac.at)（`name: "cosmokit"`, `version: "0.1.0"`, `api: "rust"`），在保留原仓目录布局前提下以独立包内入口 `CONSUMER_40_AT` 真实导入并执行全部 40 项上游运行时导出及完整类型成员（`Never`、`ExtractResult`、`MaybeArray`、`Promisify`、`Dict`、`Awaitable`、`IntersectBoth`/`IntersectPair`、`PropertyKey`、`JsDate`、`DateNumber`、`Volatile`/`VolatileSnapshot`）。
  - [`tools/dsh/probes/cosmokit-index-types.ts`](../../tools/dsh/probes/cosmokit-index-types.ts) 补全 `Promisify`、`MaybeArray`、`Get`、`Extract`、`Intersect`、`Awaitable`、`Dict`、`Volatile` 正反 `tsc` 断言（含 `@ts-expect-error`）；[`upstream/maps/vendor/cosmokit/src/index.toml`](../../upstream/maps/vendor/cosmokit/src/index.toml) 补充 `[[type_exports]]`、`[auto_only_helpers]`、修正 `F-2` `vendor/logger-console/src/shared.ts` 多包依赖描述，并依设计 §4 在 `[gaps]` 如实登记跨包 `dep cosmokit` (`Text/source.unsupported`) 边界。
- **活根所有权、代际防悬垂句柄与全边可达（[`vendor/cosmokit/src/misc.at`](../../vendor/cosmokit/src/misc.at)）**：
  - 新增 `_js_slot_gen` 代际数组：首次分配设 `__gen = 1`，复用 `_js_free_slots` 时递增 `__gen`；`container_raw_alive`、`assert_handle_alive`、`js_handle_is_live`、`unbox_js_val` 与 `same_ref` 共同阻止陈旧句柄读取或等同复用后同槽新对象（失活后访问抛出 `ReferenceError: Stale JsVal handle accessed after slot reclamation/reuse` -> `trap:LangError`）。
  - 新增正常消费者生命周期原语 `js_root_scope_enter` / `js_root_scope_pin` / `js_root_scope_exit` / `js_heap_safepoint` / `js_heap_set_auto_gc` / `js_heap_gc_runs`：独立消费者退出作用域自动触发安全点回收，`index.spec.at` 与独立消费者测试不再调用测试专用 `js_heap_collect`。
  - `js_heap_collect_internal` 补齐所有活动 `_js_root_scopes`、数组元素、`JS_FUNC` (`fid == 2` volatile 写闭包)、`proto`、`ArrayBufferView -> backing`、普通属性及 `ACC_GET_CONST` 访问器常量对象捕获的全边可达性。
- **双端可比观测与 Windows 原生工作集采样分离（[`tools/dsh/probes/cosmokit-index.ts`](../../tools/dsh/probes/cosmokit-index.ts) / [`vendor/cosmokit/tests/index.spec.at`](../../vendor/cosmokit/tests/index.spec.at) / [`tests/test_dsh_017_package_lifetime.py`](../../tests/test_dsh_017_package_lifetime.py)）**：
  - 删除 `cosmokit-index.ts` 与 `index.spec.at` 共享 `TRACE|` 中的常量 `flat_live: true, slots_reused: true`，双端共同检查 3 个长期根经 3×1000 轮与正对照释放后的完整性及双消费者共享存活；Auto 侧另由 `LIFECYCLE_METRICS|` 实测 `alloc - reclaim == live` 全程不变量（`baseline_live=7`, `live_rounds=[7,7,7]`, `slots=[1034,5007,5007,5007]`, `total_allocs=17537`, `total_reclaimed=17537`, `leak_live=[407,807,1207]`, `post_cleanup_live=7`, `accounting_ok=true`, `gc_runs=11`）。
  - 修正 [`vendor/cosmokit/tests/misc.spec.at`](../../vendor/cosmokit/tests/misc.spec.at) 第 175/204/242/251/285 行 5 处未入堆回调日志数组字面量，显式标 `"__cid": -1, "__gen": 0`。
  - 通过 Windows 64 位 `psapi.GetProcessMemoryInfo` 实采活进程 6 阶段内存与工作集（[`tests/test_dsh_017_package_lifetime.py`](../../tests/test_dsh_017_package_lifetime.py) `long_proc`）：

| 阶段 | Allocs | Reclaimed | Live (`alloc - reclaim`) | Total Slots | Free Slots | Windows `WorkingSetSize` | Windows `PrivateUsage` |
|---|---|---|---|---|---|---|---|
| `warmup` | 612 | 603 | 9 | 612 | 603 | 5,373,952 B (5.12 MiB) | 1,486,848 B (1.42 MiB) |
| `round1` (+600 图) | 3,012 | 3,003 | 9 | 2,409 | 2,400 | 5,857,280 B (5.59 MiB) | 1,593,344 B (1.52 MiB) |
| `round2` (+600 图) | 5,412 | 5,403 | 9 | 2,409 | 2,400 | 5,873,664 B (5.60 MiB) | 1,789,952 B (1.71 MiB) |
| `round3` (+600 图) | 7,812 | 7,803 | 9 | 2,409 | 2,400 | 5,976,064 B (5.70 MiB) | 1,875,968 B (1.79 MiB) |
| `leak_retained` (+200 保留图) | 8,612 | 8,003 | 609 | 2,409 | 1,800 | 11,337,728 B (10.81 MiB) | 7,245,824 B (6.91 MiB) |
| `post_release` (作用域退出) | 8,612 | 8,603 | 9 | 2,409 | 2,400 | 6,434,816 B (6.14 MiB) | 2,191,360 B (2.09 MiB) |

## R2-A 补差 7/7 审计反例完整对照账本

来源：[r2-a-port-audit.md](../reviews/r2-a-port-audit.md) §2，全部在 [`tests/test_dsh_011_verify_contract.py`](../../tests/test_dsh_011_verify_contract.py) 对照冻结 RC (`9c2670d3`) 实测闭合：

| # | 用例 | 修复前首差异（TS vs 原 Auto） | 闭合计划 | 修复后冻结 RC vs Auto 实测值 |
|---|---|---|---|---|
| 1 | `format_frac` (`Time.format(1.5)`) | `"1.5ms"` vs `"1ms"` (`Math.trunc`) | PLAN-014 | 双端全同 **`"1.5ms"`** |
| 2 | `template_invalid` (`Time.template('yyyy-MM', new Date(NaN))`) | `"NaN-NaN"` vs `"0000-01"` | PLAN-014 | 双端全同 **`"NaN-NaN"`** |
| 3 | `date_number_invalid` (`Time.getDateNumber(new Date(NaN), 0)`) | `"NaN"` vs `"0"` | PLAN-014 | 双端全同 **`"NaN"`** |
| 4 | `from_base64_urlsafe` (`Binary.toHex(Binary.fromBase64('-_8='))`) | `"fbff"` vs `""` | PLAN-015 | 双端全同 **`"fbff"`** |
| 5 | `from_hex_fallback` (`Binary.toHex(Binary.fromHex(' a-1+f'))` 无 Buffer) | `"0aff0f"` vs `""` | PLAN-015 | 双端全同 **`"0aff0f"`** |
| 6 | `url_ipv6_eq` (`deepEqual(new URL('https://[0:0:0:0:0:0:0:1]/'), new URL('https://[::1]/'), true)`) | `True` vs `False` | PLAN-016 | 双端全同 **`True`** |
| 7 | `volatile_sparse_hole` (`0 in createVolatile([, 1]).get()`) | `False` vs `True` | PLAN-012 | 双端全同 **`False`** |

## R2-A `volatile-config.spec.ts` 归属与 R2-B 交接

- **CosmoKit 7 唯一源文件（`upstream/dsh.lock` `003`–`010`，`types.ts` 无重复计数）**：`array.ts`、`index.ts`、`misc.ts`、`string.ts`、`time.ts`、`types.ts`、`volatile.ts` 全部通过 `check-source` 与 `compare`。
- **17 项 `scripts/volatile-config.spec.ts` 原测台账**：`PLAN-004` 1 项（line 121）+ `PLAN-009` 2 项（lines 99 & 133）= **3 项已在 R2-A 实测通过**；剩余 **14 项**（`describe('volatile schemas')` 13 项 + line 145 `z.date().volatile()` 报错路径）留待 **R2-B**（`PLAN-018`～`PLAN-023`）由真实 Schemastery / Settings 消费者接通。

## 提交记录（`plan-017-dev`）

| 提交 | 内容 |
|---|---|
| `af1a15f` | `feat(dsh-017): add pac.at, slot generation guards, root-scope lifecycle, full type exports, and long-process verification`（13 files, +1098/-59） |
| 后续文档提交 | `T-06` 独立复审（`docs/reviews/017-dsh-package-lifetime.md`）、本交付报告、`docs/roadmaps/native-harness.md` 回标与归档 `docs/plans/archived/017-dsh-package-lifetime.md` |

## 实测命令

1. `python -B tools/dsh/verify.py check-source 001..010 --repo D:/github/deepseek-harness` & `compare 001..010` -> 全部 10/10 `PASS`（`001` `vitest=7/7, traces=79`；`002` `vitest=2/2, traces=16`；`003` `traces=25`；`004` `vitest=1/1, traces=8`；`005` `traces=6`；`006` `traces=4`；`007` `traces=4`；`008` `traces=4`；`009` `vitest=2/2, traces=6`；`010` `traces=4`；`first_diff=null`，均走 `a2r`）
2. `python -B -m unittest discover -s tests -p "test_dsh_*.py" -v` -> **`Ran 100 tests in 4006.090s — OK`**（`test_dsh_001`～`test_dsh_017` 全绿）
3. `T-06` 独立复审（`af1a15f80e8c9f1160dd49e7ee0a481c85720a9d`，含 `$env:TEMP` 双消费者交错无 `js_heap_collect` 实测 `rec_a=1, slot_reused=true, a_live_after_reuse=false, same_ref_after_reuse=false, trap:LangError`）-> **`outcome: pass`**，**`blocking_findings: 0`**
4. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-017/auto-musk` -> `wt-guard: clean`
