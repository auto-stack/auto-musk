# PLAN-032 交付报告 · Cordis Include 增量挂载、日志台账与热补丁

> 2026-12-18。[归档 Plan](../plans/archived/032-dsh-include.md) · [独立复审](../reviews/032-dsh-include.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r3-a--装配底座loader--group--timer--logger-console--include) · [journal 映射](../../upstream/maps/vendor/include/src/journal.toml) · [patch 映射](../../upstream/maps/vendor/include/src/patch.toml) · [index 映射](../../upstream/maps/vendor/include/src/index.toml)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：
  - `vendor/include/src/journal.ts`（blob `7b52685ce953fd34c7240905b06be30c39155aed`）
  - `vendor/include/src/patch.ts`（blob `45a4700bfe1c69349140ab862172622496dde5f6`）
  - `vendor/include/src/index.ts`（blob `5dd86d50ecaeaf2e2e525348539db2280019daec`）
  - 原测 `scripts/cordis-include-journal.spec.ts`（12 项 Vitest，Win32 实测 11 通过 + 1 `skipIf(win32)`，blob `a98050dc8447efd166a35faeb9ab4109f01d8c30`）
  - 关联滞后测例：`scripts/cordis-vendor-hmr-include.spec.ts`（依赖 `cordis-plugin-hmr`）
- **阶段里程碑**：本计划交付 `@deepseek-ai/cordis-plugin-include` 3/3，补齐 **R3-A 装配底座全部 5 个 `vendor/` 包共 17 个源文件**（`loader` 9 + `group` 1 + `timer` 1 + `logger-console` 3 + `include` 3），正式交接 **R3-B**（`app-boot` / `cmdline` / `settings`）。

## 交付范围

- **纯 Auto `vendor/include/`（[`pac.at`](../../vendor/include/pac.at)、[`journal.at`](../../vendor/include/src/journal.at)、[`patch.at`](../../vendor/include/src/patch.at)、[`index.at`](../../vendor/include/src/index.at)）**：
  - `journal.at`：`diff_options`、`merge_records`、`merge`、`record`、`flatten`、`apply_changes`、`detach`、`place`、`apply_journal`（含缺失目标组回滚与 `warn` 回调）与三方合并冲突裁决 `reconcile`（文件胜出）。
  - `patch.at`：`ensure_ids`、`ensure_insert_ids`、`apply_patches`（深度克隆隔离、`insert` 校验、`name` 失配跳过、缺失 `id` 告警）、`PatchIndex`（`entry`/`key`/`file_owned`）与 `route_journal`。
  - `index.at`：`entry_list_schema`（含 `tag:yaml.org,2002:js` / `!!js` `__jsExpr` 标量）、`yaml_dump_entry_list`/`yaml_load_entry_list`、`json_stringify_pretty`、`ConfigFileError`、`StaleWriteError`、`Include`（`EntryTree` 子类、`static inject = ['loader']`、`static [EntryGroup.key] = true`、`[Service.init]()` 异步迭代器、`_drain`/`_loop`/`_assignIds`/`_scheduleApply`、`commit`/`refresh`/`flush`/`stop`、`internal/update`、`initial` 回退）、`apply_entry_patches` 与纯 Auto 可注入 `IncludeHost` / `MemoryFsHost`（支持缺失、只读 `EACCES`、瞬态重命名退避与 `StaleWriteError` 并发重读）。提取 `upstream/licenses/include-LICENSE`。
- **共享运行时栈帧与复杂度修缮**：
  - `vendor/cosmokit/src/misc.at`：消除 `slot_key()` 整数转字符串高频开销，改用整数键直接存取 `props`/`items`/`buf`，并内联 `find_own_entry_slot` 与 `JsVal.get_str` 非访问器快路径。
  - `vendor/cordis/src/{utils,runtime}.at`：`invoke_js_function` / `clone_custom_proxy_handler` / `rt_fibers_*` / `fiber_disp_*` 改用 O(1) 索引与原位 `remove`+`insert` 不变式，补齐代理/可调用/`Context` 稠密缓存表。
  - `vendor/loader/src/config_runtime.at`：拆分 `dispatch_loader_callable` 大分支为独立函数压低 Windows 1 MB 默认栈帧深，并在 `ldr_op_iso_patch_ctx` Step 4 经微任务展开嵌套 `Group/Entry` 调用链至 O(1) 深度。
- **验证基建与测试**：更新 [`upstream/dsh.lock`](../../upstream/dsh.lock)（`[leaves."032"]` 含 `journal.ts`/`patch.ts` 两条 `scc_peer_sources`）、3 份 TOML 映射与 `[gaps]`、[`tools/dsh/verify.py`](../../tools/dsh/verify.py)（新增 `PlanSpec.expected_vitest_pending` 严格校验与 `PLAN_SPECS["032"]`）、[`include.ts`](../../tools/dsh/probes/include.ts)、[`include-types.ts`](../../tools/dsh/probes/include-types.ts)、[`include.spec.at`](../../vendor/include/tests/include.spec.at) 与 [`test_dsh_032_include.py`](../../tests/test_dsh_032_include.py)。

## 实测口径拆分（不混计，全部运行于默认 1 MB 栈与默认 `2^24` WU 预算）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **冻结 Vitest 原测（RC）** | `scripts/cordis-include-journal.spec.ts` | **`vitest = 11/11` passed + `1` expected `skipIf(win32)` pending**（`vitest_total_count=12, vitest_pending_count=1`，0 改写） |
| **双端行为对照（TS RC vs Auto A2R）** | [`include.ts`](../../tools/dsh/probes/include.ts) vs [`include.spec.at`](../../vendor/include/tests/include.spec.at) | **`compare 032` `auto_cases=4, traces=8, first_diff=null`**（`type_probe=0`、`engine="a2r"`、`legacy_dispatches=0`、`bin_sha256=de5a0ce87181dd89`/`06c2955ad15d1a9f`、`ALL_SPEC_PASS\|4`；Auto 端另含只读保持、`EACCES` 瞬态重命名退避与 `StaleWriteError` 重读合并尾测） |
| **来源、单测、变异与跨包消费** | [`test_dsh_032_include.py`](../../tests/test_dsh_032_include.py)、`wt-guard` | `check-source 032` PASS（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=19`）；全套 `unittest` **`4/4 OK`**（`1519.595s`；含 3 项来源负控、4 项语义变异负控、`tsc` 正反类型控与 `include.index` 跨包消费）；合入后再度全跑复验；零 `use.rs` / 零 `extern "C"`、`wt-guard` `clean` |
| **跨期回归（V-05）** | `010`、`026`、`027`、`030`、`031`、`011` | `010`（`4/4`）、`026`（`12/12` Vitest + `8` traces）、`027`（`8` traces）、`030`（`5/5` Vitest + `8` traces）、`031`（`7/7` Vitest + `8` traces）与 `test_dsh_011_verify_contract.py`（`4/4 OK`）全部通过 |

## 提交记录（`plan-032-dev`）

| 提交 | 内容 |
|---|---|
| `c2e699d` | `plan-032: implement @deepseek-ai/cordis-plugin-include in pure Auto with dual-side parity and O(1) runtime fixes`（首轮独立复审通过 `blocking_findings: 0`） |
| 收尾文档提交 | T-06 独立复审报告（[`032-dsh-include.md`](../reviews/032-dsh-include.md)）、本交付报告、`docs/designs/014-native-harness.md` §2.1 SD-01、`docs/roadmaps/native-harness.md` 回标与计划归档 [`docs/plans/archived/032-dsh-include.md`](../plans/archived/032-dsh-include.md) |
