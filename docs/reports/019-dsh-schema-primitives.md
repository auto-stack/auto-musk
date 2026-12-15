# PLAN-019 交付报告 · 基础校验器、数值约束与 bitset

> 2026-12-15。[归档 Plan](../plans/archived/019-dsh-schema-primitives.md) · [独立复审](../reviews/019-dsh-schema-primitives.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r2-b--schemastery-与首个跨包配置消费者) · [index 映射](../../upstream/maps/vendor/schemastery/src/index.toml)

## 基线

- **冻结上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）；源文件 `vendor/schemastery/src/index.ts`（blob `6edc132c49e2d0a2d845ddd00a8dae7d2d525380`），切片范围第 `385–400`、`415–421`、`464–479`、`556–575`、`588–595`、`653–757`、`924–939` 行及 `defineMethod`（`878–922`）对应分支。

## 交付范围

- **CosmoKit 增量底座（[`vendor/cosmokit/src/misc.at`](../../vendor/cosmokit/src/misc.at) / [`vendor/cosmokit/src/index.at`](../../vendor/cosmokit/src/index.at) / [`upstream/maps/vendor/cosmokit/src/index.toml`](../../upstream/maps/vendor/cosmokit/src/index.toml)）**：
  - 因 `A2xDyn` 不含 `f64` 变体，在 `misc.at` 新增 `_js_floats: List<f64>` 存储精确 IEEE-754 浮点（`JS_FLOAT`、`JS_POS_INF`、`JS_NEG_INF`），并在 `js_same_value_zero`/`js_strict_equal` 对齐有限浮点、`±0` 与 `±Infinity` 等价性。
  - 新增 `JsVal.of_ctor`、`js_builtin_ctor`、`js_new_ctor`、`js_get_prototype_of`、`js_instanceof`（在 `js_heap_collect_internal` 惰性初始化后根护内建原型与构造器；按 `fid >= 100` 守卫保持 `volatile.at` `fid == 2` 兼容性）以及 `OBJ_REGEXP` `source`/`flags` 存取以使 `cosmokit.index.pick` 原生生效；经 `cosmokit.index` 导出 5 个新辅助符号并在 `index.toml` `[auto_only_helpers]` 如实登记。
- **Schemastery 基础校验器、数值算法、RegExp 与 bitset（[`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at)）**：
  - 仅从 `cosmokit.index.*` 导入（零 `use.rs`、零 `extern "C"`）；实现 `schema_from`（含 `null`/`undefined` -> `any`、字面量 -> `const.required()`、现成 Schema 身份保留、仅按 `same_ref(js_builtin_ctor(...))` 识别内建构造器以拒绝伪 `FakeString`、自定义构造器 -> `is().required()`、未知普通对象抛 `TypeError`）。
  - 实现 `schema_never`、`schema_const`（`deep_equal_loose` + 原定义身份返回）、`schema_string`（纯 Auto 回溯 ECMAScript RegExp 引擎 `js_regexp_test`，支持 `i`/`m`/`s`/`u`/`y` 且先判正则后判 UTF-16 码元长度）、`schema_number`/`natural`/`percent`（精确 `check_within_range`、`decimal_shift`、`is_multiple_of`，保留负 `step` 绝对值与科学计数路径，无 epsilon 近似）、`schema_boolean`、`schema_bitset`（`i64` 安全 32 位补码位运算，仅接纳数字项、保留数组原引用/顺序/未知键、命中 `meta.default` 时仅返回 1 元组）、`schema_function`、`schema_is`（区分构造器 `instanceof` 与按名原型链查找，无原型对象抛 `TypeError: Cannot convert object to primitive value`）及元数据方法 `min`/`max`/`step`/`role`/`pattern` 与格式化器。
- **验证驱动收紧与 019 登记（[`tools/dsh/verify.py`](../../tools/dsh/verify.py) / [`upstream/dsh.lock`](../../upstream/dsh.lock) / [`upstream/maps/vendor/schemastery/src/index.toml`](../../upstream/maps/vendor/schemastery/src/index.toml)）**：
  - `verify.py` `verify_symbol_presence` 对非 barrel 映射的 `fn`/`method`/`type`/`global`/`const` 改为定义级正则检查，避免后续计划调用已有公开函数导致前序 `check-source` 删除负控失效。
  - 注册 `PLAN_SPECS["019"]`、`[leaves."019"]` 及 `index.toml` 23 项 `plan = "019"` 符号与 3 项测试，从 `[deferred]` 移出 `plan_019`（保留 `plan_020`～`plan_022`）。

## 实测口径拆分（不混计）

| 口径类别 | 目标与测试项 | 实测结果 |
|---|---|---|
| **新增双端探针（TS RC vs Auto A2R）** | `tools/dsh/probes/schema-primitives.ts` vs `vendor/schemastery/tests/schema-primitives.spec.at` | **`compare 019` `auto_cases=3, traces=11, first_diff=null`**（`engine="a2r"`, `legacy_dispatches=0`）；TS 解析至 `vendor/schemastery/src/index.ts` 与 `vendor/cosmokit/src/index.ts`，Auto 消费 `cosmokit` + `schemastery` 两独立包 |
| **上游 `vitest` 现状** | 冻结 RC `vendor/schemastery` 上游原测 | **`vitest=skip(probe)`**（`PLAN-019` 为 `index.ts` 基础原语切片，上游全套原测由 `022`/`023` 汇总收口） |
| **单端对照（类型与负控）** | `tools/dsh/probes/schema-primitives-types.ts`、`tests/test_dsh_019_schema_primitives.py`、`T-06` 独立外部消费者包 | TS `tsc` 负控 3/3 拒绝 + Auto 跨包 1 正 3 负通过；V-04 4 项变异负控（`step-from-zero`、`boolean-0-as-false`、`bitset-drop-adapted`、`string-drop-regexp-flags`）全触发 `divergence` 或中止；`T-06` `$env:TEMP` 外部消费者包实测 `PROBE_A`～`PROBE_D` 通过（`engine=="a2r"`, `legacy_dispatches==0`） |

## 提交记录（`plan-019-dev`）

| 提交 | 内容 |
|---|---|
| `ceee3c4` | `dsh(019): implement schemastery primitives, numeric step/shift, regexp, is, and bitset`（13 files, +3518/-21；T-06 复审绑定基线） |
| 后续文档提交 | `T-06` 独立复审报告（[`019-dsh-schema-primitives.md`](../reviews/019-dsh-schema-primitives.md)）、本交付报告、`docs/designs/014-native-harness.md` 更新、`docs/roadmaps/native-harness.md` 回标与归档 [`docs/plans/archived/019-dsh-schema-primitives.md`](../plans/archived/019-dsh-schema-primitives.md) |

## 实测命令

1. `python -B tools/dsh/verify.py check-source 001..010, 018, 019 --repo D:/github/deepseek-harness` -> **`12/12 PASS`**（含定义级符号检查修复）
2. `python -B tools/dsh/verify.py compare`（`003` 25 traces、`006` 4 traces、`007` 4 traces、`009` 6 traces & `vitest=2/2`、`010` 4 traces、`018` 13 traces、`019` 11 traces）-> **全部 `PASS`**（`first_diff=null`, `engine="a2r"`, `legacy_dispatches=0`）
3. `python -B -m unittest -v tests/test_dsh_011_verify_contract.py tests/test_dsh_018_schema_core.py tests/test_dsh_019_schema_primitives.py` -> **`Ran 12 tests in 1463.688s — OK`**；T-06 在 `ceee3c4ae67a2980ba3ef472b243ca1727af31bb` 重放 `006/007/009/018/019` 单测 -> **`Ran 28 tests in 3315.207s — OK`**（此前 `003` & `010` 同基线 `13/13 OK`）
4. `T-06` 独立复审（[`019-dsh-schema-primitives.md`](../reviews/019-dsh-schema-primitives.md)）-> **`outcome: pass`**，**`blocking_findings: 0`**（记录 2 项非阻塞提示：`Schema.is(name)` 原型链 `pctor` 目前限定 `JS_FUNC`、纯 Auto RegExp 尚不含 `\1` 与 `(?<=...)`，供 `020`～`022` 按需扩展）
5. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-019/auto-musk` -> `wt-guard: clean`

## 转交下一计划（`PLAN-020`）

- [`PLAN-020`](../plans/020-dsh-schema-compose.md) 将基于当前原语与扩展机制实现 `array`、`dict`、`tuple`、`object`、`union`、`intersect`、`transform`、`date`、`regExp`、`arrayBuffer` 与 `set`/`push`/`property`/`merge`。
