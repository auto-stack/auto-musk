# PLAN-049 独立复审报告 · `@deepseek-ai/dsh-system-prompt` 系统提示词装配、作用域覆盖与工具排序

- **复审结论**：**`PASS`**
- **blocking_findings**：`0`
- **non_blocking_findings**：`7`
- **被审提交**：`2ce5b89ce206a4a4ebc1c705e2ce8fcf3fda9870`（分支 `plan-049-dev`，worktree `D:/autostack/.wt/musk-049/auto-musk`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审子代理**：`PLAN-049 Independent Reviewer`（`30ea56d5-e58c-43aa-9f10-d4870270215e`，只读）

## 已核验通过项

- **逐行语义审计**：对比固定 commit `9c2670d3bce5275e0d1610272958121af87787bb:packages/core/system-prompt/src/index.ts` 与三份上游规格（`system-prompt.spec.ts`、`scoped.spec.ts`、`tool-order.spec.ts`）：
  - 内置段（`harness:identity`、`deployment:persona-prefix`、`deployment:persona-suffix`）、`PERSONA_PREFIX_SECTION`、`PERSONA_SUFFIX_SECTION`、`TOOL_ORDER_REST`、35 项 `SECTION_ORDERS`、6 项 `CONTEXT_ORDERS` 与 `SystemPrompt.Config` schema 默认值全部与上游一致。
  - 变量插值：`match_group_at` 匹配 `/^\{\{([^{}]*)\}\}/`，孤立 `{{` 保持字面量，畸形引用按 16 UTF-16 code units + `\u{2026}` 截断，`is_valid_variable_name` 匹配 `/^[a-z][a-z0-9_]*$/`，`variables.has_own(...)` 屏蔽 `constructor` 等原型键（注册自有属性时允许覆盖），未知与 `undefined` 错误消息一致（含 `(none)`），`interpolate: false` 保留字面量，替换值不再二次扫描，context 错误正确归因 `context "<name>"`。
  - 注册生命周期与回滚：非有限 `order` 抛 `TypeError`，非法变量名抛 `Error`，重复校验委托 `dsh_scope.index.create_named_entries`，`system-prompt/change` 监听抛错回滚与 disposer 幂等委托 `dsh_scope.index.create_scoped_layers` + `effect`。
  - `assemble()` 瀑布流、单/多 `complete: true` 语义、短路返回、工具 schema 隔离克隆、`knownNames` 限制、`toolOrder` 重复/rest/未知/保留名校验、`suppressRuntimeContext()`（全局与作用域）及 `refreshContext()` 均对齐上游。
  - 作用域遮蔽与派发：基于 `create_scoped_layers` 与 `scope_target(this_arg, scope)`。
- **纯净度与仓库卫生**：`packages/core/system-prompt/` 下共 3 个文件（`pac.at`、`src/index.at`、`tests/system_prompt.spec.at`）；零 `.rs`、零 `use.rs`、零 `extern "C"`；`PromptCallable` 仅 2 字段（`op Str`、`state JsVal`）；全部跨包 `use` 导入均为桶入口（`<pkg>.index.*`）；零 `proxy_set` 调用（仅未用 import，见非阻塞 #2）；零 `0.0d / 0.0d`；零 `Str` `<` 比较；LF-only（0 CRLF）；`wt-guard: clean`。
- **锁文件、映射、探针与测试**：`upstream/dsh.lock` `[leaves."049"]` 全部 blob SHA 与固定 RC5 精确匹配（`package.json`: `e7e5bf8113d2b2a21a1587a56b095d1f64fd4667`，`src/index.ts`: `66d0e53a39a8f8bf8329c89629db571a8e65cd83`，`tests/system-prompt.spec.ts`: `ab27791466f12693957a3c76a8e217276aafaa41`）；`docs/plans/049-dsh-system-prompt.md` 记录的 `scoped.spec.ts`（`b9ffa1a09207fde225fb8e3b1e7d8e299a4c4e05`）与 `tool-order.spec.ts`（`9218dab72ae79b67ba43f0ae6e7c50f473453182`）均精确匹配；`index.toml` 含 `[package_imports]`（`dsh_scope.index`）、20 项符号、4 项映射测试及 6 项 `auto_only_helpers`；`PLAN_SPECS["049"]` 与 `tests/test_dsh_049_system_prompt.py`（2 负控 + 4 语义变异）均完整有效。
- **复审独立运行命令结果**：
  - `wt-guard.ps1`：`wt-guard: clean — D:\autostack\.wt\musk-049\auto-musk 下无任何 reparse point`（exit 0）
  - `check-source 049`：`check-source PASS plan=049 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=20 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-049-xhzanrqy`（exit 0，`scc_deferred_sources == []`）
  - `compare 049`：`compare PASS plan=049 vitest=87/87 auto_cases=4 traces=8 bin_sha256=cc080a21d405cadb out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-049-wf47dnr5`（exit 0，`vitest_pending_count=0`，`type_probe=0`，`trace_steps_compared=8`，`first_diff=null`，`proof.engine="a2r"`，`a2r_dispatches=1`，`legacy_dispatches=0`）

## 非阻塞观察（`non_blocking_findings: 7`）

1. `packages/core/system-prompt/src/index.at:1357` — Duplicate global `variable` error message wording drift: emits `"for a per-agent override, register through that agent's \`agent.ctx\` instead"` instead of upstream `packages/core/system-prompt/src/index.ts:421` (`"for a per-agent value, register through that agent's \`agent.ctx\` instead"`). No upstream spec asserts `"per-agent value"`.
2. `packages/core/system-prompt/src/index.at:10,27,30` — Unused imports: `cosmokit.index.js_number_to_string`, `cordis.index.proxy_set`, and `cordis.index.throw_js_val`. (Confirmed zero `proxy_set` calls exist in the file body.)
3. `packages/core/system-prompt/src/index.at:974,997` — `refresh_context_impl` uses empty string `""` as the tombstone sentinel in `req_names` when marking consumed required context entries; a required context registered with name `""` would not be restored when absent from `assembly.contexts` (upstream uses `Map.delete(accepted.name)` at `index.ts:597`).
4. `packages/core/system-prompt/src/index.at:437,448` — `section_order_of` and `context_order_of` fall back to `0` for unknown order names instead of JS `undefined` (upstream types constrain callers to `PromptSectionOrderName` / `PromptContextOrderName`).
5. `packages/core/system-prompt/src/index.at:204-227` — `json_quote` escapes `"`, `\`, `\n`, `\r`, `\t` but does not `\u00xx`-escape other ASCII control characters `< 0x20` (unlike `JSON.stringify` at upstream `index.ts:662`).
6. `packages/core/system-prompt/src/index.at:1438-1440` — In `wf_finalize` when `suppressed === true`, a non-array `contexts` returned by a waterfall listener yields empty array via `raw_ctxs.arr_len()` instead of throwing `TypeError` as JS `.filter(...)` would.
7. `packages/core/system-prompt/src/index.at:265-275` — `units_to_str` recombines surrogate pairs fully inside `[lo, hi)` and calls `char.from_codepoint(cp)` on individual units; an unpaired surrogate split at the `open + 16` malformed-reference snippet boundary could differ from JS `String.prototype.slice`.

## 环境备注

- 上游工作树 `D:/github/deepseek-harness` 当前检出在较新的 `d87fa15ef2c744cab21b4684eb7bd3d882c36a39`（post-RC5）；本计划 `verify.py` 与独立复审均严格通过 `git show 9c2670d3bce5275e0d1610272958121af87787bb:<path>` 读取固定基线。
