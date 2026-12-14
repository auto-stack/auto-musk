# PLAN-013 交付报告 · 字符串别名、类型与数字属性键

> 2026-12-14。[归档 Plan](../plans/archived/013-dsh-string-identity.md) · [独立复审](../reviews/013-dsh-string-identity.md) · [设计 014](../designs/014-native-harness.md) · [移植路线](../roadmaps/native-harness.md#r2-next) · [string 映射](../../upstream/maps/vendor/cosmokit/src/string.toml) · [index 映射](../../upstream/maps/vendor/cosmokit/src/index.toml)

## 交付范围

- **纯 Auto `PropertyKey` 全数值域与 ES262 `Number::toString`（[`vendor/cosmokit/src/string.at`](../../vendor/cosmokit/src/string.at)）**：
  - 保留既有 `prop_num(int)`、`prop_str`、`prop_sym`、`prop_sym_empty` 对外入口，扩展 `PropertyKey`（新增 `num_f64 f64`、`num_kind int` 与常量 `NUM_KIND_INT`/`F64`/`NAN`/`POS_INF`/`NEG_INF`/`NEG_ZERO`）及构造函数 `prop_num_f64`、`prop_neg_zero`、`prop_nan`、`prop_pos_inf`、`prop_neg_inf`。
  - 实现纯 Auto `js_number_to_string(x f64)`，严格按 ES262 §6.1.6.1.20 处理 `NaN`、`Infinity`、`-Infinity`、`-0 -> "0"`、整数补零（`k <= n <= 21`）、定点小数（`0 < n <= 21` / `-6 < n <= 0`）及科学计数边界（`1e20` -> `100000000000000000000`、`1e21` -> `1e+21`、`1.23e21` -> `1.23e+21`、`1e-6` -> `0.000001`、`1e-7` -> `1e-7`、`1e-21` -> `1e-21`）。
  - `format_property` 按键种类严格分流：`PROP_STR` 走 `format_property_str`（`"1.5"` -> `["1.5"]`、`"0"` -> `["0"]`、`"-0"` -> `["-0"]`、`"NaN"` -> `.NaN`、`"Infinity"` -> `.Infinity`），`PROP_NUM` 走数值通道（`1.5` -> `[1.5]`、`-0` -> `[0]`、`NaN` -> `[NaN]`、`Infinity` -> `[Infinity]`、`-Infinity` -> `[-Infinity]`），禁止提前转字符串破坏点号判定。
  - 新增 `camel_case_utf16`、`param_case_utf16`、`snake_case_utf16` `List<int>` 单元数组入口，与 `capitalize_utf16`/`uncapitalize_utf16` 一并对照首字符扩张（`'ßeta' -> 'SSeta'`、`'ﬃa' -> 'FFIa'`、`'İa' -> 'i\u0307a'`）、合法代理对（`'😀a'`、`'\u{10428}a'`）与 6 组孤立高低代理项（`0xD800`/`0xDC00`）。
  - 全程纯 Auto，零 `use.rs` / `extern "C"` 且未改动 `auto-lang`。
- **区分别名身份、值等价与真实单符号重导出（[`vendor/cosmokit/src/index.at`](../../vendor/cosmokit/src/index.at) / [`tools/dsh/verify.py`](../../tools/dsh/verify.py)）**：
  - `vendor/cosmokit/src/index.at` 改为真实导入别名重导出 `pub use string.camel_case as camelize` 与 `pub use string.param_case as hyphenate`，并补充导出 `prop_num_f64`/`prop_neg_zero`/`prop_nan`/`prop_pos_inf`/`prop_neg_inf`/`js_number_to_string`。
  - `tools/dsh/verify.py` 的 `verify_barrel_reexports` 扩展支持 `pub use <mod>.<sym> as <alias>` 并校验 `source_target` 映射一致性；`upstream/maps/vendor/cosmokit/src/index.toml` 将 `camelize`/`hyphenate` 绑定 `source_target = "camel_case"` / `"param_case"`，同时将新辅助函数记入 `[[type_exports]]`，保持 `expected_runtime_export_count = 40`。
  - [`tools/dsh/probes/cosmokit-string.ts`](../../tools/dsh/probes/cosmokit-string.ts) 与 [`vendor/cosmokit/tests/string.spec.at`](../../vendor/cosmokit/tests/string.spec.at) 移除假 `TRACE|alias_identity` 字段，改以 `alias_behavior` 对照等价输出，并由 TS 端 `assert.strictEqual(camelize, camelCase)` / `assert.strictEqual(hyphenate, paramCase)`（输出 `TS_ALIAS_IDENTITY|...`）独立拦截同输出包装函数。
  - 按 Design §4 记录已验证的 Auto 语言边界及最小复现诊断：`source.module-symbol`（`imported function ... is not a value`，PLAN-964）、`source.module-path`（`a module cannot import from itself`，禁止模块内自重导出，因此 `string.at` 保留同名转发供直接 `use string.*` 调用）、`Verify/verify.type-mismatch`（闭包无 `==`）以及无递归字符串字面量模板类型（由 [`tools/dsh/probes/cosmokit-string-types.ts`](../../tools/dsh/probes/cosmokit-string-types.ts) `tsc --strict` 对照 `camelize<'x_y'> == 'x_y'` vs `'xY'`、`hyphenate<'AB'> == '-a-b'` vs `'ab'`）。
- **验证与回归用例（[`tests/test_dsh_013_string_identity.py`](../../tests/test_dsh_013_string_identity.py) / [`tests/test_dsh_010_cosmokit_index.py`](../../tests/test_dsh_010_cosmokit_index.py)）**：
  - `test_dsh_013_string_identity.py` 4 项综合验证覆及 `V-01`–`V-04` 正反测试（包含 TS/Auto 同输出包装函数拒签、`generated.rs` 单符号身份检查、3 项 Design §4 语言边界最小复现、18 项数值与 13 项字符串与 4 项 Symbol 键字节对照、6 组孤立代理项、`tsc` 编译期拒签及数值截断 / `NaN` 误入字符串 / 类型导出删除负控）。
  - `test_dsh_010_cosmokit_index.py` 新增 `wrapper-instead-of-alias` 桶篡改负控。

## 提交记录（`plan-013-dev`）

| 提交 | 内容 |
|---|---|
| `4d52e69` | `feat(dsh-013): enforce string alias identity, ES262 number property keys, and UTF-16 surrogates`（12 files, +1034/-55：`string.at`、`index.at`、`verify.py`、`cosmokit-string.ts`、`cosmokit-string-types.ts`、`string.spec.at`、`string.toml`、`index.toml`、`test_dsh_010`、`test_dsh_013`、`014-native-harness.md` SD-01 及 Plan r2 状态） |
| 后续文档提交 | `T-06` 独立复审（`docs/reviews/013-dsh-string-identity.md`）、本交付报告、`docs/roadmaps/native-harness.md` 回标与归档 `docs/plans/archived/013-dsh-string-identity.md` |

## 验收判据与复审结果

| 判据 | 结论 | 实测依据 |
|---|---|---|
| AC-01 别名身份与包装区分 | 达成 | TS `assert.strictEqual(camelize, camelCase)` / `(hyphenate, paramCase)` 实测拦截同输出包装函数（剥离 `strictEqual` 的退化探针漏放）；Auto `index.at` `pub use string.camel_case as camelize` / `pub use string.param_case as hyphenate` 在双独立消费者 `generated.rs` 中编译为同一 Rust 符号 `fn_*_string_camel_case` / `fn_*_string_param_case`，篡改为包装函数同时触发 `generated.rs` 失配与 `check-source 010` 报错；`string.at` 内部转发限制及 3 项最小诊断复现依 Design §4 登记于 `string.toml` |
| AC-02 数字属性键与 UTF-16 边界 | 达成 | `compare 006` 对 18 个 IEEE-754 数值样本、13 个字符串键、4 个 Symbol 键、首字符扩张（`'ßeta'`/`'ﬃa'`/`'İa'`）及 6 组孤立高低代理项单元数组双端零差异（`first_diff=null`）；字符串与数值键名严格隔离 |
| AC-03 类型约束与真实消费者证据 | 达成 | `cosmokit-string-types.ts` `tsc --strict` 实测确认 `camelize<'x_y'>=='x_y'` vs `'xY'`、`hyphenate<'AB'>=='-a-b'` vs `'ab'` 与 `@ts-expect-error`；Auto 编译期拒绝 `capitalize(123)`/`format_property("raw")`；`index.at` 与 `string_consumer.at` 双端对照全同；数值截断、`NaN` 字符串分流误导及删除类型导出负控均失败 |
| AC-04 `V-05` 回归、`SD-01` 与独立复审 | 达成 | `check-source` & `compare` `006`/`010` 全 `PASS`；`unittest` `006/010/011/013` `Ran 20 tests in 882.813s — OK`；`T-06` 独立复审（`4d52e69a01edee396a124fed423314551f4f3671`）`outcome: pass`，`blocking_findings: 0`；主干 `--ff-only` 落地复验通过 |

## 实测命令

1. `python -B tools/dsh/verify.py check-source 006 --repo D:/github/deepseek-harness` & `compare 006` -> `PASS`（`symbols=14`，`auto_cases=4 traces=4`，`first_diff=null`，`engine=a2r`，`a2r_dispatches=1`，`legacy_dispatches=0`）
2. `python -B tools/dsh/verify.py check-source 010 --repo D:/github/deepseek-harness` & `compare 010` -> `PASS`（`symbols=41`，`auto_cases=4 traces=4`，`first_diff=null`，`engine=a2r`，`a2r_dispatches=1`，`legacy_dispatches=0`）
3. `python -B -m unittest -v tests/test_dsh_006_cosmokit_string.py tests/test_dsh_010_cosmokit_index.py tests/test_dsh_011_verify_contract.py tests/test_dsh_013_string_identity.py` -> `Ran 20 tests in 882.813s — OK`
4. `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-013/auto-musk` -> `wt-guard: clean`
