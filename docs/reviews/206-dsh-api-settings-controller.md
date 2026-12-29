# PLAN-206 独立复审报告 · `@deepseek-ai/dsh-api-settings-controller`（**整包闭合 3/3**）

- **最终裁决**：`VERDICT: PASS`（Round 2）
- **阻塞项**：`0`
- **非阻塞项**：`4`（Round 1 为 `6`；其中数组字符串化、同步抛错收集与 `sc_` 命名前缀已随 `74bd8f7` 修复）
- **复审对象**：
  - Round 1（`VERDICT: FAIL`，`2` 阻塞 / `6` 非阻塞）：`plan-206-dev @ f21bb68`
  - Round 2（`VERDICT: PASS`，`0` 阻塞 / `4` 非阻塞）：`plan-206-dev @ 74bd8f7`（`f21bb68..74bd8f7`）
- **复审代理**：`03b2f0e2-edb8-46bc-9fb3-7c1753b3a7b2`（只读 `self` 子代理）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）

## Round 1 → 修复 → Round 2 核验结论

- **阻塞项 #1 已解决**：`packages/api/settings-controller/src/credentials.at:75-86` 与 `src/index.at:97-108` 移除了以 `js_get_prototype_of(new_error_with_stack("", ""))`（即 `Object.prototype`）为基准的原型链遍历，改为对齐仓内 `spe_is_error_instance` 约定：`val.tag() == TAG_OBJECT && (is_remote_error_instance(...) || (name, message, stack 均为字符串))`。Round 2 轨迹验证 `{ message: 'secret detail' }` → `"[object Object]"`、`{ code: 'ERR' }` → `"[object Object]"`、`['a', 'b']` → `"a,b"`。
- **阻塞项 #2 已解决**：`packages/api/settings-controller/src/credentials.at:329,361,401-403` 在 `cc_handle_set`/`cc_handle_unset` 中传入返回 `JsVal.of_undefined()` 的 `write_ok` 回调，不再透传 provider 的非 `undefined` 返回值。Round 2 轨迹验证 provider 返回 `"sk-should-not-return"` 时 `setRetIsUndef: true`、`unsetRetIsUndef: true`。
- **随附修复的非阻塞项**：
  - `cc_stringify` / `sc_stringify`（`TAG_ARRAY`）将 `null`/`undefined` 元素序列化为空串 `""`。
  - `cc_handle_describe` 将同步抛错包装为 `promise_reject(threw)` 推入 `promises`，不再在 `promise_all` 前短路。
  - `src/index.at` 中 `cc_wrap_noop_ok` → `sc_wrap_noop_ok`、`cc_rid_of` → `sc_rid_of`。
  - 探针/Auto 规范补充了 `setRetIsUndef`/`unsetRetIsUndef`、普通对象/数组拒写与 `abortDuringOpen`；单测新增 2 项变异（`credentials_set_leaks_provider_value`、`plain_object_treated_as_error`，共 8 项变异）。
- **验证回执**：
  - `check-source 206`：`PASS plan=206 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=8`
  - `compare 206`：`PASS plan=206 vitest=18/18 auto_cases=4 traces=8 bin_sha256=4ee5fdd0fefd449b`（`auto-traces.jsonl` 与 `ts-traces.jsonl` 逐字节一致，各 6318 字节）
  - `tests.test_dsh_206_api_settings_controller`：`Ran 4 tests in 1114.034s — OK`（8/8 变异全部被 `"TS vs Auto divergence"` 击杀）

## 残留非阻塞发现（4）

1. **结构化 Error 判定边界**（`credentials.at:82-85`、`index.at:104-107`）：在 `vendor/cordis` 的 `new_error_with_stack` 仍使用 `Object.prototype` 前，同时拥有全字符串 `name`/`message`/`stack` 的普通对象仍会被视作 Error-like。
2. **剩余探针覆盖缺口**：`default_open_text_file`（`index.at:473-490`）及 provider 方法的同步抛错路径尚未被 mock 探针覆盖。
3. **`TAG_FLOAT` `String()` 格式化**（`credentials.at:102-104`、`index.at:124-126`）：`js_json_stringify` 会将 `NaN`/`Infinity`/`-Infinity` 转为 `"null"`。
4. **次要边界守卫**：`sc_namespace_view`（`index.at:265`）对真值非数组 `secrets` 静默返回 `[]`；`t_err_snap`（`tests/dsh_api_settings_controller.spec.at:100`）对无字符串 `message` 的非 remote 错误回退为 `"error"`（当前用例未触发）。
