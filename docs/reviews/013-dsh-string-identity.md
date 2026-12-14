---
plan: PLAN-013
plan_id: PLAN-013
plan_revision: 2
stage: review
task_id: T-06
commit: "4d52e69a01edee396a124fed423314551f4f3671"
reviewed_commit: "4d52e69a01edee396a124fed423314551f4f3671"
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: "9c2670d3bce5275e0d1610272958121af87787bb"
outcome: pass
blocking_findings: 0
reviewer: Independent Reviewer
reviewed_at: 2026-12-14
---

# PLAN-013 独立复审报告 · 字符串别名、类型与数字属性键

> **复审结论**：**`outcome: pass`**（`commit: 4d52e69a01edee396a124fed423314551f4f3671`，`plan_revision: 2`，`blocking_findings: 0`，无阻塞项，含 2 项非阻塞提示）。

- **Plan**：[013-dsh-string-identity.md](../plans/013-dsh-string-identity.md)（`plan_id: PLAN-013`，`plan_revision: 2`）
- **复审任务**：T-06（`owner_stage: review`，AC-01～04、V-01～05、Design §4 语言边界核查）
- **Worktree**：`D:/autostack/.wt/musk-013/auto-musk`（分支 `plan-013-dev`）
- **提交范围**：`4d52e69a01edee396a124fed423314551f4f3671`（`feat(dsh-013): enforce string alias identity, ES262 number property keys, and UTF-16 surrogates`，12 files changed, +1034/-55）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`；`vendor/cosmokit/src/string.ts` blob `6f7084488196e9d73075dfcdb72cd5998ba6dfe6`；`vendor/cosmokit/src/index.ts` blob `b6b7144168ae62cf1242fe051baa4ba35babcaa7`）
- **复审约束遵守**：未编辑任何源码、探针、规范、映射、测试或设计文件；全部命令均在 `D:/autostack/.wt/musk-013/auto-musk` 或以 `--root D:/autostack/.wt/musk-013/auto-musk --repo D:/github/deepseek-harness` 并使用 `python -B` 执行；唯一写入文件为本复审报告 `docs/reviews/013-dsh-string-identity.md`。

---

## 1. 提交卫生与范围核查

1. **`git -C D:/autostack/.wt/musk-013/auto-musk show --stat 4d52e69a01edee396a124fed423314551f4f3671`**（退出码 0）：
   - 仅改动 12 个文件：`docs/designs/014-native-harness.md`（SD-01）、`docs/plans/013-dsh-string-identity.md`、`tests/test_dsh_010_cosmokit_index.py`、`tests/test_dsh_013_string_identity.py`、`tools/dsh/probes/cosmokit-string-types.ts`、`tools/dsh/probes/cosmokit-string.ts`、`tools/dsh/verify.py`、`upstream/maps/vendor/cosmokit/src/index.toml`、`upstream/maps/vendor/cosmokit/src/string.toml`、`vendor/cosmokit/src/index.at`、`vendor/cosmokit/src/string.at`、`vendor/cosmokit/tests/string.spec.at`。
2. **禁止项扫描**：
   - `reparse` 点 / junction / symlink：`[]`（零重解析点）。
   - `use.rs` 文件：`[]`（零 `use.rs`）。
   - `vendor/cosmokit` 内 `extern "C"`：`[]`（纯 Auto 实现，零 FFI）。
   - 014～016 相关模块（`time.at`、`types.at`、`misc.at` URL/Base64/Hex 审计反例）均未被触碰。

---

## 2. 独立验证命令与原样结果

| 检查项 | 命令 | 退出码 | 实测输出摘要 |
|---|---|---|---|
| `check-source 006` | `python -B D:/autostack/.wt/musk-013/auto-musk/tools/dsh/verify.py check-source 006 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-013/auto-musk` | 0 | `check-source PASS plan=006 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=14 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-006-5jf6ga5l` |
| `compare 006` | `python -B D:/autostack/.wt/musk-013/auto-musk/tools/dsh/verify.py compare 006 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-013/auto-musk` | 0 | `compare PASS plan=006 vitest=skip(probe) auto_cases=4 traces=4 bin_sha256=951913622081961b out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-006-xoq22dk2`；回执 `exits={pnpm_install:0, vitest:null, type_probe:0, ts_driver:0, auto_codegen:0, rustc:0, auto_run:0, compare:0}`，`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| `check-source 010` | `python -B D:/autostack/.wt/musk-013/auto-musk/tools/dsh/verify.py check-source 010 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-013/auto-musk` | 0 | `check-source PASS plan=010 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=41 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-010-bu79s7aa` |
| `compare 010` | `python -B D:/autostack/.wt/musk-013/auto-musk/tools/dsh/verify.py compare 010 --repo D:/github/deepseek-harness --root D:/autostack/.wt/musk-013/auto-musk` | 0 | `compare PASS plan=010 vitest=skip(probe) auto_cases=4 traces=4 bin_sha256=c0e47cabce64ffaf out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-010-zw0oyfvt`；回执 `exits={pnpm_install:0, vitest:null, type_probe:0, ts_driver:0, auto_codegen:0, rustc:0, auto_run:0, compare:0}`，`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| 013 + 006 + 010 单测 | `Push-Location D:/autostack/.wt/musk-013/auto-musk; python -B -m unittest -v tests/test_dsh_013_string_identity.py tests/test_dsh_006_cosmokit_string.py tests/test_dsh_010_cosmokit_index.py` | 0 | `Ran 16 tests in 744.176s` — `OK`（013 4/4、006 7/7、010 5/5 全通） |
| 011 回归补充验证 | `Push-Location D:/autostack/.wt/musk-013/auto-musk; python -B -m unittest -v tests/test_dsh_011_verify_contract.py` | 0 | `Ran 4 tests in 110.046s` — `OK`（确认 `verify.py` 改动未破坏合同测试） |

---

## 3. 逐项验收复核（AC-01～AC-04 与 V-01～V-05）

### AC-01 / V-01：别名身份与同输出包装函数区分能力

1. **TS 端区分能力（已独立核实）**：
   - `tools/dsh/probes/cosmokit-string.ts` 将 `TRACE|` 字段改为 `alias_behavior`（不再以值相等伪代 `alias_identity`），并独立执行 `assert.strictEqual(camelize, camelCase)` 与 `assert.strictEqual(hyphenate, paramCase)`，输出 `TS_ALIAS_IDENTITY|camelize===camelCase:true,hyphenate===paramCase:true`。
   - `test_v01_alias_identity_ts_and_auto_barrel_with_wrapper_negatives` 将 `vendor/cosmokit/src/string.ts` 的 `export const camelize = camelCase` / `export const hyphenate = paramCase` 替换为同输出包装函数 `export function camelize(source: string) { return camelCase(source) }` / `export function hyphenate(source: string) { return paramCase(source) }` 后，`cosmokit-string.ts` 抛出 `AssertionError` 并以非零退出码失败；而剥离 `assert.strictEqual` 的退化探针错误放行（退出码 0），证明真实身份断言对包装函数具备区分能力。
2. **Auto 端区分能力（已独立编译并检查 `generated.rs` 与 `check-source 010`）**：
   - `vendor/cosmokit/src/index.at` 使用 `pub use string.camel_case as camelize` 与 `pub use string.param_case as hyphenate`。
   - 独立编译两个消费者模块 `ca.at`（导入 `index.camel_case`、`index.param_case`）与 `cb.at`（导入 `index.camelize`、`index.hyphenate`），A2R 生成的 `generated.rs` 中：
     - `fn_p3_appm2_ca_run_a` 与 `fn_p3_appm2_cb_run_b` 均直接调用完全相同的单符号 `fn_p3_appm6_string_camel_case` 与 `fn_p3_appm6_string_param_case`。
   - 将 `index.at` 改为同输出包装函数导出（`pub use string.camelize` / `pub use string.hyphenate`）：
     - `generated.rs` 中 `cb` 退化调用 `*_string_camelize` / `*_string_hyphenate`（被 `test_v01_alias_identity_ts_and_auto_barrel_with_wrapper_negatives` 捕获）；
     - `verify.py check-source 010`（依赖 `verify_barrel_reexports` 新增的 `as <alias>` 解析与 `source_target` 校验）独立拒绝该篡改，实测退出码 1：`ERROR: barrel re-export camelize expected string.camel_case in vendor/cosmokit/src/index.at, got ('string', 'camelize', 1653)`（`hyphenate` 亦同，见 `test_v01_negative_barrel_tampering_rejected`）。

### AC-02 / V-02：数值属性键域（ES262 `Number::toString`）与键类型分离

- `vendor/cosmokit/src/string.at` 在保留 `prop_num(int)` 的前提下，为 `PropertyKey` 增加 `num_f64 f64`、`num_kind int`（`NUM_KIND_INT`/`F64`/`NAN`/`POS_INF`/`NEG_INF`/`NEG_ZERO`）及构造器 `prop_num_f64`、`prop_neg_zero`、`prop_nan`、`prop_pos_inf`、`prop_neg_inf`。
- `js_number_to_string(x f64)` 严格按 ES262 §6.1.6.1.20 处理 `NaN`、`Infinity`、`-Infinity`、`-0 -> "0"`、整数补零（`k <= n <= 21`）、定点小数（`0 < n <= 21` 与 `-6 < n <= 0`）以及指数边界（`e+21`/`e-7`/`e-21`）。
- `format_property` 按 `kind` 分流：`PROP_STR` 走 `format_property_str`（`"1.5"` -> `["1.5"]`、`"0"` -> `["0"]`、`"-0"` -> `["-0"]`、`"NaN"` -> `.NaN`、`"Infinity"` -> `.Infinity`），`PROP_NUM` 按数值路径输出 `[1.5]`、`[0]`（含 `-0`）、`[NaN]`、`[Infinity]`、`[-Infinity]`，未将键提前混成字符串。
- `compare 006` 实测 `case_3_v03_format_property_and_paths` 对全部 18 个数值样本、13 个字符串键及 4 个 Symbol 键（含 `Symbol("")`、`Symbol('a"b')`）双端零差异（`first_diff: null`）。

### AC-02 & AC-03 / V-03：UTF-16 边界、孤立代理项与类型约束

- `vendor/cosmokit/src/string.at` 补充 `camel_case_utf16`、`param_case_utf16`、`snake_case_utf16` 及已有 `capitalize_utf16`/`uncapitalize_utf16`，对首字符扩张（`'ßeta' -> 'SSeta'`、`'ﬃa' -> 'FFIa'`、`'İa' -> 'i\u0307a'`）、合法代理对（`'😀a'`、`'\u{10428}a'`）及 6 组孤立高低代理项（`0xD800`/`0xDC00`）编码单元数组双端实测完全一致。
- `tools/dsh/probes/cosmokit-string-types.ts` 通过 `tsc --strict --noEmit` 验证 `camelize<'x_y'> == 'x_y'`（相对运行时 `'xY'`）、`hyphenate<'AB'> == '-a-b'`（相对运行时 `'ab'`）及 `@ts-expect-error`（对运行时分歧断言和 `formatProperty({})` / `formatProperty(null)` / `formatProperty(undefined)` / `capitalize(123)` 的编译期拒绝）。移除 `camelize`/`hyphenate` 类型导出后 `tsc` 失败（`test_v04_ts_type_mutation_negative_control` & `test_v04_index_consumer_and_negative_controls`）。
- Auto 编译期类型拒绝由 `test_v03_utf16_surrogates_expansions_and_type_divergence` 实测覆盖 `capitalize(123)` 与 `format_property("raw")` 均编译失败。

### AC-03 / V-04：真实消费者调用与负控

- `test_v04_index_consumer_and_negative_controls` 通过 `index.at` 实际导入 `hyphenate`、`format_property`、`prop_num_f64`、`prop_str`，与冻结版 TS `vendor/cosmokit/src/index.ts` 对照 `L1`～`L4` 输出全同；`string.spec.at` 第 4 组通过 `string_consumer.at`（镜像 `vendor/cordis/src/logger.ts`）验证 `resolve_logger_name` 与 `attach_logger_tracker` 双端全同。
- 负控实测均触发失败：`truncate-number-channel-to-int`（截断小数回退整数）与 `convert-nan-via-str-ident`（将 `NaN` 数值键误导回字符串标识符路径）均在 `compare 006` 报 `divergence` 失败；删去类型导出在 `tsc` 报错；将 `index.at` 别名替换为包装函数在 `generated.rs` 身份断言及 `check-source 010` 均失败。

### AC-04 / V-05 & SD-01：全量回归与规范增量

- `006` 与 `010` 的 `check-source` 与 `compare` 全通过；`docs/designs/014-native-harness.md` §2.1 已按 SD-01 更新实测范围并引用 `013 报告` 与 `string.toml` `[gaps]`。
- `upstream/maps/vendor/cosmokit/src/index.toml` 将新增数值辅助（`PropertyKey`、`prop_num_f64`、`prop_neg_zero`、`prop_nan`、`prop_pos_inf`、`prop_neg_inf`、`js_number_to_string`）计入 `[[type_exports]]`，保持 40 项运行时导出精确计数（`expected_runtime_export_count = 40`）且对 `camelize`/`hyphenate` 显式登记 `source_target = "camel_case"` / `"param_case"`。

---

## 4. Design §4 语言能力缺口核查

- `test_v01_alias_identity_ts_and_auto_barrel_with_wrapper_negatives` 对三条语言边界在当前 `auto.exe` 上运行了最小复现并核对确切诊断：
  1. 导入函数作一等值：`source.module-symbol`（`is not a value`，关联 PLAN-964）。
  2. 同模块自重导出 `pub use m.camel_case as camelize`：`source.module-path`（`a module cannot import from itself`）。
  3. 闭包 `==` 比较：`Verify/verify.type-mismatch`。
- 上述缺口与 TS 递归字面量类型（`camelize<S>`/`hyphenate<S>`）、UTF-8 `Str` 无法直接承载孤立 UTF-16 代理项（由 `*_utf16` `List<int>` 路径覆盖）均已在 `upstream/maps/vendor/cosmokit/src/string.toml` `[gaps]` 如实登记，未以返回值相同替代真实身份绑定，符合 Design §4。

---

## 5. 非阻塞提示（S4 Notes）

1. `vendor/cosmokit/src/string.at` 中的 `int_to_text(n int)` 对负数使用 `v = 0 - v`；若直接传入 `int` 最小值（如 `-2147483648`）将触发有符号取反溢出，普通 `js_number_to_string` 指数（`±324` 内）不受影响，后续顺手可复用 `misc.int_to_str`。
2. `vendor/cosmokit/src/string.at` 仍保留同名转发函数 `camelize` / `hyphenate` 供直接 `use string.*`（及 `string.spec.at` 内部）调用；受限于 Auto 的 `source.module-path` 规则，真实符号别名身份仅在 `index.at`（`pub use string.camel_case as camelize` / `pub use string.param_case as hyphenate`）层成立并受 `verify.py` 强制约束，当前已在注释、`string.toml` `[gaps]` 与本报告中明确界定，待 `auto-lang` 放开模块内别名或一等函数值比较（PLAN-964）后再补闭环。
