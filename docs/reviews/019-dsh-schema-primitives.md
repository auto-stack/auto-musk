---
plan: PLAN-019
plan_id: PLAN-019
plan_revision: 1
stage: review
task_id: T-06
commit: ceee3c4ae67a2980ba3ef472b243ca1727af31bb
reviewed_commit: ceee3c4ae67a2980ba3ef472b243ca1727af31bb
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
reviewer: Independent Reviewer
reviewed_at: 2026-12-15
---

# PLAN-019 独立复审报告 · 基础校验器、数值约束与 bitset

> **复审结论**：**`outcome: pass`**（`commit: ceee3c4ae67a2980ba3ef472b243ca1727af31bb`，`plan_revision: 1`，`blocking_findings: 0`，无阻塞项，含 2 项非阻塞提示）。

- **Plan**：[019-dsh-schema-primitives.md](../plans/019-dsh-schema-primitives.md)（`plan_id: PLAN-019`，`plan_revision: 1`）
- **复审任务**：T-06（`owner_stage: review`，AC-01～04、V-01～05 独立重放、纯 Auto 零 FFI 与 `wt-guard` 卫生、`cosmokit.index.*` 桶导入边界、`index.toml` 符号映射核对、`$env:TEMP` 全新独立外部消费者包实测）
- **Worktree**：`D:/autostack/.wt/musk-019/auto-musk`（分支 `plan-019-dev`）
- **提交范围**：`ceee3c4ae67a2980ba3ef472b243ca1727af31bb`（`dsh(019): implement schemastery primitives, numeric step/shift, regexp, is, and bitset`，13 files changed, +3518/-21）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`；`vendor/schemastery/src/index.ts` blob `6edc132c49e2d0a2d845ddd00a8dae7d2d525380`）
- **复审约束遵守**：未修改任何源码、探针、规范、映射、测试、计划或设计文件；所有命令均在 `D:/autostack/.wt/musk-019/auto-musk` 与 `--repo D:/github/deepseek-harness` 下执行并使用 `python -B`；`$env:TEMP` 独立外部消费者包及临时比对输出目录均已彻底清理；唯一写入文件为本复审报告 `docs/reviews/019-dsh-schema-primitives.md`（未跟踪）。

---

## 1. 提交卫生、纯 Auto 与映射核查

1. **`git show --stat ceee3c4ae67a2980ba3ef472b243ca1727af31bb`**（退出码 0）：
   - 改动限于 13 个目标文件：`docs/designs/014-native-harness.md`、`docs/plans/019-dsh-schema-primitives.md`、`tests/test_dsh_019_schema_primitives.py`、`tools/dsh/probes/schema-primitives-types.ts`、`tools/dsh/probes/schema-primitives.ts`、`tools/dsh/verify.py`、`upstream/dsh.lock`、`upstream/maps/vendor/cosmokit/src/index.toml`、`upstream/maps/vendor/schemastery/src/index.toml`、`vendor/cosmokit/src/index.at`、`vendor/cosmokit/src/misc.at`、`vendor/schemastery/src/index.at`、`vendor/schemastery/tests/schema-primitives.spec.at`。
   - `git rev-parse HEAD` 确认为 `ceee3c4ae67a2980ba3ef472b243ca1727af31bb`。
2. **禁止项与隔离边界扫描**：
   - `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-019/auto-musk`：`wt-guard: clean — D:\autostack\.wt\musk-019\auto-musk 下无任何 reparse point`（退出码 0，零 junction/symlink）。
   - `git ls-files "*use.rs*"`：返回空（退出码 0，零 `use.rs`）。
   - `git grep -n 'extern "C"' -- vendor/ tools/ tests/`：返回空（退出码 1，零 `extern "C"`，纯 Auto 实现、零 FFI）。
3. **桶导入与符号映射核对**：
   - [`vendor/schemastery/pac.at`](../../vendor/schemastery/pac.at) 声明 `dep "cosmokit" { path: "../cosmokit" }`。
   - [`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at) 第 7–20 行仅从 `cosmokit.index.*` 导入（`Dict`、`JsKey`、`JsSymbol`、`JsVal`、`clone`、`deep_equal_loose`、`is_non_nullable`、`is_nullable`、`js_builtin_ctor`、`js_get_prototype_of`、`js_instanceof`、`js_number_to_string`、`pick`、`str_to_utf16`），全文无绕过桶的 `use cosmokit.<submodule>`。
   - [`upstream/maps/vendor/cosmokit/src/index.toml`](../../upstream/maps/vendor/cosmokit/src/index.toml) 在 `[auto_only_helpers]` 如实增列 `misc` 的 `js_builtin_ctor`、`js_new_ctor`、`js_get_prototype_of`、`js_instanceof` 及 `string` 的 `str_to_utf16`，与 [`vendor/cosmokit/src/index.at`](../../vendor/cosmokit/src/index.at) 增补的 5 条 `pub use` 一一对应。
   - [`upstream/maps/vendor/schemastery/src/index.toml`](../../upstream/maps/vendor/schemastery/src/index.toml) 新增 `[plans."019"]`、23 项 `plan = "019"` `[[symbols]]`（`from`、`never`、`const`、`string`、`number`、`natural`、`percent`、`boolean`、`bitset`、`function`、`is`、`required`、`loose`、`default`、`min`、`max`、`step`、`role`、`pattern`、`extra`、`checkWithinRange`、`decimalShift`、`isMultipleOf`）及 3 项 `[[tests]]`，未见伪造常量或绕过捷径。

---

## 2. 独立验证命令与实测输出（V-01～V-05）

### 2.1 `check-source` 与 `compare` 全量重放（`006`、`007`、`009`、`010`、`018`、`019`）

| 编号 | `check-source` 退出码与输出摘要 | `compare` 退出码与回执摘要 |
|---|---|---|
| `006` | `0` · `check-source PASS plan=006 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=14` | `0` · `compare PASS plan=006 vitest=skip(probe) auto_cases=4 traces=4 bin_sha256=a76fc062b870c54a`；`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| `007` | `0` · `check-source PASS plan=007 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=17` | `0` · `compare PASS plan=007 vitest=skip(probe) auto_cases=4 traces=4 bin_sha256=50fc9eeb823fa6d0`；`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| `009` | `0` · `check-source PASS plan=009 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=2` | `0` · `compare PASS plan=009 vitest=2/2 auto_cases=4 traces=6 bin_sha256=e10a37e6c5d5360d`；`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| `010` | `0` · `check-source PASS plan=010 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=41` | `0` · `compare PASS plan=010 vitest=skip(probe) auto_cases=4 traces=4 bin_sha256=0873c347e1fa045c`；`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| `018` | `0` · `check-source PASS plan=018 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=20` | `0` · `compare PASS plan=018 vitest=skip(probe) auto_cases=3 traces=13 bin_sha256=ce6a36e4182acc4b`；`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |
| `019` | `0` · `check-source PASS plan=019 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=23` | `0` · `compare PASS plan=019 vitest=skip(probe) auto_cases=3 traces=11 bin_sha256=3d8046954f51df1d`；`proof={engine:"a2r", a2r_dispatches:1, legacy_dispatches:0}`，`first_diff:null` |

`compare 019` 跨包消费路径核对：
- **TS 侧（`ts_resolved_imports`）**：`["@deepseek-ai/schemastery", "vendor/schemastery/src/index.ts"]`、`["@deepseek-ai/cosmokit", "vendor/cosmokit/src/index.ts"]`。
- **Auto 侧（`auto_consumed_files`）**：加载独立包 `cosmokit`（`vendor/cosmokit/pac.at` 及 7 个 `src/*.at`）、`schemastery`（`vendor/schemastery/pac.at` + `vendor/schemastery/src/index.at`）及应用测试 `vendor/schemastery/tests/schema-primitives.spec.at`。

### 2.2 `unittest` 回归套件（V-04 / V-05）

执行命令：
```powershell
python -B -m unittest -v tests/test_dsh_006_cosmokit_string.py tests/test_dsh_007_cosmokit_time.py tests/test_dsh_009_cosmokit_clone_equality.py tests/test_dsh_018_schema_core.py tests/test_dsh_019_schema_primitives.py
```
- **退出码**：`0`（`UNITTEST_EXIT=0`）
- **汇总结果**：`Ran 28 tests in 3315.207s` — `OK`
  - `test_dsh_006_cosmokit_string.py`：7/7 通过
  - `test_dsh_007_cosmokit_time.py`：7/7 通过
  - `test_dsh_009_cosmokit_clone_equality.py`：6/6 通过
  - `test_dsh_018_schema_core.py`：4/4 通过
  - `test_dsh_019_schema_primitives.py`：4/4 通过（含 `check-source` 3 项负控：错误 commit、删除符号 `schema_natural`、绕过桶导入 `cosmokit.types.deep_equal_loose`；`compare 019` 11 步全同；`tsc` 3 项 TS 编译负控 + Auto 跨包 1 正 3 负编译；4 项强制变异负控：`step-from-zero`、`boolean-0-as-false`、`bitset-drop-adapted`、`string-drop-regexp-flags`，全部按预期触发拒绝或 `divergence`）

---

## 3. 逐项源码与验收标准核查（AC-01～AC-04）

- **AC-01 / V-01（`from`、`never`、`const`、`is` 与格式器）**：[`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at) `schema_from`（第 2080–2105 行）准确分派 `null`/`undefined` -> `any`、原始值 -> `const.required()`、现成 `Schema` 原引用、仅凭 `same_ref(js_builtin_ctor(...))` 识别内建 `String`/`Number`/`Boolean`/`Function` 构造器（伪造同名 `FakeString` 落入 `is`）、自定义构造器 -> `is().required()`、普通对象抛 `TypeError`；`schema_is`（第 1924–1949 行）按函数构造器走 `js_instanceof`，按字符串名称沿 `js_get_prototype_of` 链检查 `prototype.constructor.name`。[`vendor/cosmokit/src/misc.at`](../../vendor/cosmokit/src/misc.at) 第 310–358 行在 GC 标记阶段正确根护 `_builtin_protos`、`_builtin_ctors` 与自定义构造器 `ctor_proto`。
- **AC-02 / V-02～V-03（数值步进/移位、字符串正则与 `bitset`/`const`）**：`check_within_range`（第 1089–1104 行）先检查 `max` 再检查 `min`；`decimal_shift`（第 1106–1121 行）与 `is_multiple_of`（第 1123–1150 行）使用 `Math.abs(step)`（`abs_f64`）及 `js_number_to_string` 精确十进制移位，保留 `e` 科学计数分支且无误差容限近似；`RESOLVER_STRING`（第 1813–1835 行）先执行纯 Auto 回溯 ECMA RegExp（支持 `i/m/s/u/y` flags）再按 `str_to_utf16(s).len()` 校验码元长度；`RESOLVER_BITSET`（第 1863–1916 行）与 `schema_bitset`（第 2044–2065 行）仅接纳数字位掩码，用 32 位补码位运算展开整数或归约数组（保留输入顺序、未知键与数组原引用），命中 `meta.default` 返回 `single`（长度 1），否则返回 `pair`（长度 2）；`RESOLVER_CONST`（第 1805–1812 行）用 `deep_equal_loose` 校验并返回定义时 `target` 身份。
- **AC-03 / V-04（编译正反例与变异负控）**：`tools/dsh/probes/schema-primitives-types.ts` 与 `tests/test_dsh_019_schema_primitives.py` 覆盖 TS 3 项编译负控、Auto 跨包 1 正 3 负编译控及 4 项强制变异负控，全部有效。
- **AC-04 / SD-01**：[`docs/designs/014-native-harness.md`](../../docs/designs/014-native-harness.md) §2.1 第 47 行已更新登记 `vendor/schemastery/src/index.ts`（`core` + `primitives` 切片，PLAN-018/019）的范围与实测结论。

---

## 4. `$env:TEMP` 全新独立外部消费者包实测

在 `$env:TEMP` 下新建独立外部包 `plan019-external-probe`（仅含 `pac.at` 与 `src/main.at`），`pac.at` 显式声明：
- `dep "cosmokit" { path: "D:/autostack/.wt/musk-019/auto-musk/vendor/cosmokit" }`
- `dep "schemastery" { path: "D:/autostack/.wt/musk-019/auto-musk/vendor/schemastery" }`

`src/main.at` 仅通过 `cosmokit.index.*` 与 `schemastery.index.*` 导入公开 API，以 `AUTO_ACE_RUST=ace` 调用 `D:/autostack/auto-man/target/debug/auto.exe rust src/main.at` 并经 `rustc --edition 2021` 编译执行：

- **构建与 A2R proof**：`AUTO_EXIT=0`、`[a2r] project form: 9 modules -> rust/src (entry \`main\`)`、`RUSTC_EXIT=0`、`RUN_EXIT=0`、`PROOF_JSON={"schema":"auto.plan982.rust.proof/1","engine":"a2r","a2r_dispatches":1,"legacy_dispatches":0}`。
- **实测原样 stdout**：
  - `(a)` `decimal_shift`、`is_multiple_of`、负步长 `-0.2d`、科学计数 `1e-7`（`0.0000001d`）与 `schema_percent()`：
    `PROBE_A|ds03=3|ds01=1|imo=true,true,false|r03=ok:0.3|r02=err(true):expected number multiple of 0.2 but got 0.2|rn03=ok:0.3|rn02=err(true):expected number multiple of -0.2 but got 0.2|sci1=ok:0.0000001|sci2=ok:0.0000002|sci3=ok:0.0000003|p29=ok:0.29|p57=ok:0.57|p005=err(true):expected number multiple of 0.01 but got 0.005`
  - `(b)` 伪造构造器（`js_new_ctor("String", fake_proto)` 与 `{ constructor: { name: "Foo" } }`）及真实原型继承链（`SubFoo -> Foo`）：
    `PROBE_B|fake_from_type=is|ctor_spoof=err(true):expected Foo but got [object Object]|name_spoof=err(true):expected Foo but got [object Object]|ctor_sub=ok_same_ref:true|name_sub=ok_same_ref:true`
  - `(c)` `schema_const(orig_obj)` 定义身份保留：
    `PROBE_C|len=1|same_orig=true|same_copy=false`
  - `(d)` `schema_bitset` 默认值（`tuple_len == 1`）与非默认值（`tuple_len == 2`、保持数组输入顺序/未知键与原数组引用身份）：
    `PROBE_D|def_len=1|def_val=0|arr_len=2|arr_val=3|same_arr_ref=true|ord=b,unknown,a`
- **清理确认**：`TEMP_EXISTS_AFTER_CLEANUP=False`（`$env:TEMP` 探测目录已彻底删除）。

---

## 5. 非阻塞提示（Non-Blocking Notes）

1. **`Schema.is(name)` 原型链 `constructor` 字段类型收敛**：[`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at) 第 1939–1940 行要求原型上的 `pctor` 为 `JS_FUNC`（`pctor.tag() == JsVal.of_func(0, "").tag()`）；上游 `index.ts` 第 751 行为 `prototype.constructor?.name === constructor`（理论上若原型自身被显式赋值非函数对象 `{ name: 'Foo' }` 亦会匹配）。常规构造函数均满足前者，不影响当前切片任何语义。
2. **纯 Auto ECMA RegExp 的范围边界**：[`vendor/schemastery/src/index.at`](../../vendor/schemastery/src/index.at) 第 1220–1795 行的回溯引擎已覆盖字符类、量词（含懒惰量词）、分组、前瞻与 `i/m/s/u/y` 标志；反向引用（`\1`）与后行断言（`(?<=...)`）未实现，若后续计划（如 `020`～`022` 或上游插件配置正则）引入上述语法需在对应计划中按需扩展。
