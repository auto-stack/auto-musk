# PLAN-020 交付报告 · 容器、组合、写回与类型转换

> 2026-12-15。[归档 Plan](../plans/archived/020-dsh-schema-compose.md) · [独立复审](../reviews/020-dsh-schema-compose.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r2-b--schemastery-与首个跨包配置消费者) · [index 映射](../../upstream/maps/vendor/schemastery/src/index.toml)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）；源文件 `vendor/schemastery/src/index.ts`（blob `6edc132c49e2d0a2d845ddd00a8dae7d2d525380`），切片范围第 `317–370`、`520–555`、`597–647`、`759–869`、`941–959` 行（containers、composition、in-place mutators、`transform`、`property`、`merge`、`date`/`regExp`/`arrayBuffer`）。

## 交付范围

- **CosmoKit 增量扩展（[`vendor/cosmokit/src/{misc,types,time,index}.at`](../../vendor/cosmokit/src/index.at) / [`upstream/maps/vendor/cosmokit/src/index.toml`](../../upstream/maps/vendor/cosmokit/src/index.toml)）**：
  - 于 `misc.at` 新增 `_js_date_ms64: List<i64>` 与 `JsVal.of_date_ms64` / `date_ms64`（并同步让 `date_ms()` 兼容 `has_d64` 条目），修复 `types.at` `clone_with_refs` 与 `compare_objects` 对超过 32 位毫秒时间戳（如 `1704164645000`）的克隆保留与等值判定。
  - 于 `time.at` 新增 `parse_iso_date`（空串返回 invalid Date），经 `cosmokit.index` 桶导出并在 `cosmokit/src/index.toml` `[auto_only_helpers]` 如实登记。
- **Schemastery 容器、组合与显式栈式求值器（[`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at)）**：
  - 仅从 `cosmokit.index.*` 桶导入（17 项 `use`，零 `use.rs`、零 `extern "C"`）。
  - 为解决 Rust `impl FnMut(...)` 闭包参数无法在递归容器解析与循环中按值多次移动传递的问题，将 `resolve_impl` 重构为非递归显式栈式求值器 `ResolveFrame`（`FR_RESOLVE`/`FR_ARRAY`/`FR_DICT`/`FR_TUPLE`/`FR_OBJECT`/`FR_UNION`/`FR_INTERSECT`/`FR_TRANSFORM`），完整保留 `ignore` -> `required`/`default`（含 `intersect` 首个子项回溯）-> `custom`/`resolver` -> `loose` / `autofix` / `strict` 捕获与传播时序，并开放 `schema_resolve_with_transform` / `schema_call_with_transform` 入口。
  - 实现 14 个 `PLAN-020` 映射符号：`array`（非空默认值跳过 `min` 仍检查 `max`、稀疏槽保留、`autofix`）、`dict`（`sKey` 键解析、`strict` 跳过失败键、改名写回并删除旧键、同名冲突）、`tuple`（`strict` 截断尾项 vs 非 `strict` 原位尾部保留）、`object`（`default {}`、定义键序、缺失与现有 `undefined` 区分）、`union`（无预深拷贝使后续分支可见前序失败变异、全失败 `JSON.stringify` 消息）、`intersect`（空表原引用透传、`strict=true` 子分支、先到优先合并与类型/值冲突）、`transform`（`preserve=false` 按 `result`/`adapted` 调用两次回调并回写不含 `undefined` 的 falsy `0`）、`date`/`regExp`/`arrayBuffer`（含 `SharedArrayBuffer` 与非零 `byteOffset` `Uint8Array` 视图切片、`hex`/`base64`）、`Schema.set`/`Schema.push` 就地变更保留原 `uid` 与引用、共享 `property` 与 `merge_objects`。
- **验证清单与对照驱动（[`tools/dsh/verify.py`](../../tools/dsh/verify.py) / [`upstream/dsh.lock`](../../upstream/dsh.lock) / [`upstream/maps/vendor/schemastery/src/index.toml`](../../upstream/maps/vendor/schemastery/src/index.toml)）**：
  - 注册 `PLAN_SPECS["020"]`、`[leaves."020"]`、`[plans."020"]`、14 项 `plan = "020"` `[[symbols]]` 与 4 项 `[[tests]]`，将 `plan_020` 从 `[deferred]` 移出（保留 `plan_021`～`plan_022`）。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **新增双端探针（TS RC vs Auto A2R）** | `tools/dsh/probes/schema-compose.ts` vs `vendor/schemastery/tests/schema-compose.spec.at` | **`compare 020` `auto_cases=4, traces=14, first_diff=null`**（`type_probe=0`, `engine="a2r"`, `legacy_dispatches=0`）；TS 解析至 `vendor/schemastery/src/index.ts` 与 `vendor/cosmokit/src/index.ts`，Auto 独立消费 `cosmokit` 与 `schemastery` 包 |
| **上游 `vitest` 现状** | 冻结 RC `vendor/schemastery` 上游原测 | **`vitest=skip(probe)`**（`PLAN-020` 为 `index.ts` 容器组合切片，上游完整测试由 `022`/`023` 收口） |
| **单端对照（类型与负控）** | `tools/dsh/probes/schema-compose-types.ts`、`tests/test_dsh_020_schema_compose.py`、`T-06` `$env:TEMP` 外部消费者 | TS `tsc` 3/3 负控拒绝 + Auto 跨包 1 正 3 负通过；V-04 4 项变异负控（`transform-drop-second-callback`、`intersect-non-strict-branches`、`merge-objects-overwrite`、`arraybuffer-view-full-backing`）全触发 `divergence`；`T-06` 独立外部消费者包通过 `REVIEW020_EXT_PASS` 与 `REVIEW020_EDGE_PASS`（`engine=="a2r"`, `legacy_dispatches==0`） |

## 提交记录（`plan-020-dev`）

| 提交 | 内容 |
|---|---|
| `bdd4338` | `dsh(020): schemastery compose containers, writeback, transform & date/regexp/arrayBuffer factories`（15 files, +3202/-65；T-06 复审绑定基线） |
| 后续文档提交 | `T-06` 独立复审报告（[`020-dsh-schema-compose.md`](../reviews/020-dsh-schema-compose.md)）、本交付报告、`docs/designs/014-native-harness.md` 与 `docs/roadmaps/native-harness.md` 回标及归档 [`docs/plans/archived/020-dsh-schema-compose.md`](../plans/archived/020-dsh-schema-compose.md) |

## 实测命令

1. `python -B tools/dsh/verify.py check-source` & `compare`（`003`, `007`, `008`, `009`, `010`, `018`, `019`, `020`）-> **全部 `PASS`**（`009` 含 `vitest=2/2`；`020` `symbols=14, auto_cases=4, traces=14, first_diff=null`）。
2. `python -B -m unittest -v tests/test_dsh_008_cosmokit_binary.py tests/test_dsh_009_cosmokit_clone_equality.py tests/test_dsh_018_schema_core.py tests/test_dsh_019_schema_primitives.py tests/test_dsh_020_schema_compose.py` -> **`Ran 25 tests in 2938.815s — OK`**；同基线 `test_dsh_003` + `007` + `010` -> **`Ran 20 tests in 1629.518s — OK`**。
3. `T-06` 独立复审（[`020-dsh-schema-compose.md`](../reviews/020-dsh-schema-compose.md)）-> **`outcome: pass`**，**`blocking_findings: 0`**（4 项非阻塞提示留待后续按需处理）；并重放 `check-source`/`compare` `008,009,018,019,020`、`test_dsh_020_schema_compose.py`（`4/4 OK`）及 `$env:TEMP` 两套独立消费者包实测。
4. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-020/auto-musk` -> `wt-guard: clean`。

## 转交下一计划（`PLAN-021`）

- [`PLAN-021`](../plans/021-dsh-schema-roundtrip.md) 将基于已就位的容器/组合底座实现 `toJSON`、`refs`、两遍图重建、`lazy` 延迟构建、`simplify` 与 `i18n`/`deprecated`/`experimental`/`description`/`comment`/`link`/`disabled`/`collapse`/`hidden`/`mergeDesc`/`getInner`/`extractKeys` 剩余元数据方法。
