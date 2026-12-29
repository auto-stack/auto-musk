# PLAN-208 独立复审报告 · `@deepseek-ai/dsh-client-store`（**整包闭合 2/2**）

- **最终裁决**：`VERDICT: PASS`（Round 2）
- **阻塞项**：`0`
- **非阻塞项**：`3`（Round 1 为 `5`；其中 `raf` 监听器去重、`index.toml` `[gaps]` 范围说明与计划文档轨迹/变异措辞已随 `fe3239f` 修复）
- **复审对象**：
  - Round 1（`VERDICT: FAIL`，`3` 阻塞 / `5` 非阻塞）：`plan-208-dev @ 7052ce7`
  - Round 2（`VERDICT: PASS`，`0` 阻塞 / `3` 非阻塞）：`plan-208-dev @ fe3239f`（`7052ce7..fe3239f`）
- **复审代理**：`ddb08851-9307-4fce-b5a2-a1382107f98d`（只读 `self` 子代理）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）

## Round 1 → 修复 → Round 2 核验结论

- **Round 1 #1（冻结数组 `shallow_equal`）— 核实误报并保留显式防御**：经实测 `vendor/cosmokit/src/misc.at:2006-2012` 的 `JsVal.tag()` 已将 `JS_FROZEN_ARRAY (9)` 归一化为 `JS_ARRAY (5)`，故 `own_enumerable_string_keys()` 本身已支持冻结数组。`fe3239f` 在 `packages/client/store/src/index.at` 新增本地 `cs_own_keys(v)` 作为显式防御性等价实现（未改动 `vendor/cosmokit`），并补充 `frozenArrDiff`/`frozenArrVsEmpty`/`frozenArrVsObj`/`frozenArrVsMut` 断言。
- **阻塞项 #2 已解决（`cs_draft_find_child` 命中 `-1` 墓碑槽位）**：`cs_draft_find_child` 改为要求 `keys.arr_get(i).as_str() == key && cid >= 0`，跳过失效槽位。已由 `replacedA`（读→替→双写）与 `draft_find_child_hits_tombstone` 变异护卫。
- **阻塞项 #3 已解决（`sort` 空实现与结构性数组操作陈旧子草稿覆盖）**：新增 `cs_draft_flush_arr_children(did, copy)`，在 `pop`/`shift`/`unshift`/`reverse`/`sort`/`splice` 前刷写活跃已修改子草稿并清空 `childKeys`/`childIds`；实现稳定插入 `sort`（支持可选比较器与 `cs_str_cmp` 码点默认序，`undefined` 置尾）并返回草稿代理。已由 `unshiftedItems`、`sortedNums` 与 `skip_arr_flush_children` 变异护卫。
- **随附修复的非阻塞项**：
  - `raf` 模式监听器列表按 `same_ref` 去重（对齐 `Set` 语义）。
  - `upstream/maps/packages/client/store/src/index.toml` `[gaps]` 补充 `immer` 受限子集边界说明。
  - `docs/plans/208-dsh-client-store.md` 同步修正为 `8` 项变异与 `4 个用例 / 8 条 Auto/TS 轨迹`。
- **验证回执**：
  - `check-source 208`：`PASS plan=208 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=21`
  - `compare 208`：`PASS plan=208 vitest=20/20 auto_cases=4 traces=8 bin_sha256=78f2ed726c184f13`（严格 TS 类型探针 `ts_typeprobe_relaxed_any=False` PASS）
  - `tests.test_dsh_208_client_store`：`test_01`/`test_02`/`test_04` 通过；`test_03_mutations_killed`（8/8 变异全部被 `"TS vs Auto divergence"` 击杀）`Ran 1 test in 836.469s — OK`

## 残留非阻塞发现（3）

1. **跨结构性数组操作保留的别名元素草稿**：若调用方在 `unshift` 等操作前保存 `const item = d.items[0]` 并在操作*后*再写入 `item.n = 99`，因 `cs_draft_flush_arr_children` 已清空 `childKeys`/`childIds`，该后置写入不会回写（极罕见别名用法，当前实现安全阻止了陈旧下标覆写）。
2. **`cs_sort_key_str` 普通对象退化**：回退为 `js_json_stringify(v)` 而非 `"[object Object]"`（原始值与自定义比较器排序不受影响）。
3. **`notify_subscribers` 可迭代对象范围**：支持数组及含 `.forEach` 的集合（如 `Set`），覆盖当前全部调用方。
