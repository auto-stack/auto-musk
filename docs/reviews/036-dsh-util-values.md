---
plan: PLAN-036
plan_id: PLAN-036
plan_revision: 1
stage: review
task_id: T-06
commit: 2f0ca0a2e696e53c33c62a691795f05e22eb456b
reviewed_commit: 2f0ca0a2e696e53c33c62a691795f05e22eb456b
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
non_blocking_findings: 4
reviewer: Independent Reviewer
reviewed_at: 2026-12-18
---

# PLAN-036 独立复审报告 · 启动前置值与流式 JSON 解析工具包（`@deepseek-ai/dsh-util-values`）

> **复审结论**：**`outcome: pass`**（首轮即通过于提交 `2f0ca0a2e696e53c33c62a691795f05e22eb456b`，`blocking_findings: 0`，`non_blocking_findings: 4`）。

- **Plan**：[036-dsh-util-values.md](../plans/archived/036-dsh-util-values.md)
- **Worktree**：`D:/autostack/.wt/musk-036/auto-musk`（分支 `plan-036-dev`）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）：
  - `packages/util/values/src/index.ts`（blob `b6488245de8b41004e335e1c276c7780d82f3dc9`；伴随单测 `weak-map-with-values.spec.ts` 3 项，blob `165f03981557536187c4b41e65692ff66d9836a3`）
  - `packages/util/values/src/partial-json.ts`（blob `2fd6f7867eed136d7ca3ee558622c435995b4bd0`；伴随单测 `partial-json.spec.ts` 99 项，blob `94116b4c89cdab45dafd0e5d880771e7d9c431f0`）

---

## 1. 审核要点与上游逐行核对

1. **`packages/util/values` 拆环实现（`pac.at`、`src/{core,partial_json,index}.at`）**：
   - 将上游 `index.ts` ↔ `partial-json.ts` 同包 2 文件循环导入无环拆解为 `core.at` → `partial_json.at` → 纯 `pub use` 汇总桶 `index.at`。
   - 完整交付并映射全 9 项公开符号：`JsonValue`、`assert_never`、`snapshot_json_value`、`is_json_value`、`deep_equal_json`、`deep_freeze`、`WeakMapWithValues`、`LengthReadOptions` 与 `PartialArguments`。
   - 确认冻结 RC 之后新增的 `hasPlainPrototype` / `browser-user-agent.ts` 等内容未引入或移植（`NONE_FOUND`）。
2. **`vendor/schemastery/src/index.at` 跨包前置修复（`PLAN-022`）**：
   - 修复 `json_stringify_str` 对 `str_to_utf16` 高低代理对直接调用 `char.from_codepoint(u)` 触发 `InvalidScalar` 陷阱的问题：正确配对 UTF-16 高低代理重组补充平面码点，并将未配对孤立代理按小写 `\uXXXX` 输出，同时补充 `compare 022`（`17/17` Vitest + `7` traces）回归验证通过。
   - `packages/util/values/src/partial_json.at` 移除闭合字符串走宽松 `json_parse_exact` 的捷径并内联严格转义/控制字符解码 `pj_decode_strict_string_units`，确保 `\q` 与未转义控制字符均精确置位 `invalid`。
3. **验证驱动、锁文件与映射**：
   - `tools/dsh/verify.py` 扩展 `PLAN_SPECS["036"]`，并在 `check_source` 支持当叶包声明 `scc_shared_targets` 且主 `index.at` 为纯 `pub use` 重导出桶时由 `scc_shared_targets`（`core.at`）承担 runtime helpers 桶导入必检（同时保留 `index.at` 的越界绕过禁止检查）。
   - `upstream/dsh.lock`（`[leaves."036"]` 含 `scc_shared_targets = ["packages/util/values/src/core.at"]` 与 `partial-json.ts` peer）、两份 TOML 映射（[`index.toml`](../../upstream/maps/packages/util/values/src/index.toml)、[`partial-json.toml`](../../upstream/maps/packages/util/values/src/partial-json.toml)）、[`tools/dsh/probes/util-values.ts`](../../tools/dsh/probes/util-values.ts)、[`tools/dsh/probes/util-values-types.ts`](../../tools/dsh/probes/util-values-types.ts)、[`packages/util/values/tests/util_values.spec.at`](../../packages/util/values/tests/util_values.spec.at) 与 [`tests/test_dsh_036_util_values.py`](../../tests/test_dsh_036_util_values.py) 齐全一致。

---

## 2. 纯 Auto、桶边界与独立复验输出

1. **禁止项扫描**：`packages/util/**/*.at` 中 `use.rs` / `extern "C"` 为 **`0` 匹配**。
2. **`wt-guard`**：`pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-036/auto-musk` 输出 `clean`。
3. **独立复审机在 `2f0ca0a2e696e53c33c62a691795f05e22eb456b` 实测**：
   - `python -B tools/dsh/verify.py check-source 036 --repo D:/github/deepseek-harness` -> `PASS`（`plan=036 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=9`）
   - `python -B tools/dsh/verify.py compare 036 --repo D:/github/deepseek-harness` -> `PASS`（`vitest=102/102`, `vitest_total_count=102`, `vitest_pending_count=0`, `exits.type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=3ca7115e19a8c9ba`）
   - `python -B tools/dsh/verify.py compare 022 --repo D:/github/deepseek-harness` -> `PASS`（`vitest=17/17`, `auto_cases=4`, `traces=7`, `bin_sha256=b8660111a9e00d7f`）
   - `python -B -m unittest tests.test_dsh_036_util_values.Plan036UtilValuesTest.test_01_check_source_and_purity tests.test_dsh_036_util_values.Plan036UtilValuesTest.test_04_typeprobe_and_cross_pkg_controls -v` -> `Ran 2 tests in 94.109s — OK`
   - `git status --short` 为空（干净工作树）。

---

## 3. 非阻塞观察项（`4`）

1. **`[NB-01]` 数组非索引自有属性检测约束（已于 `index.toml` `[gaps]` 留痕）**：`core.at` 中 `has_plain_array_shape` 调用 `JsVal.own_keys()`，受限于 `vendor/cosmokit/src/misc.at` 当前 `JS_ARRAY` 返回 `[]`，无法追踪挂在数组对象上的额外非索引命名属性。
2. **`[NB-02]` `deep_equal_json` 指针短路边界**：`deep_equal_json` 行 346 对 `a.same_ref(b.share())` 短路；`cosmokit` 中 `JsVal.of_nan()` 共享静态表示，若误传入两个 `NaN` 会返回 `true`，不过 `NaN` 并非合法 `JsonValue`（`is_json_value` 与 `snapshot_json_value` 均严格拒绝）。
3. **`[NB-03]` 孤立 UTF-16 代理与 UTF-8 转换**：`partial_json.at` `utf16_units_to_str` 将中半截代理或孤立 `\uD83D` 映射为 U+FFFD（`65533`）以保证 Auto `Str` 合法 UTF-8，而 `string_length` 与 `string_exceeds` 按 UTF-16 码元计长保持精确一致。
4. **`[NB-04]` `partial_json.at` 次级 `cordis.index` 桶导入边界检查位置**：`partial-json.toml` `[package_imports]` 校验 `schemastery.index`，`partial_json.at` 对 `cordis.index` 的桶合规由 `tests/test_dsh_036_util_values.py::test_01_check_source_and_purity` 与 `index.toml` 侧共享核检查覆盖。
