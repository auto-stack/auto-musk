# PLAN-050 独立复审报告 · `@deepseek-ai/dsh-session` 底座类型、序列范围、请求头折叠、工具历史、尾修复与分叉种子（第 1/3 片）

- **复审结论**：**`PASS`**
- **blocking_findings**：`0`
- **non_blocking_findings**：`4`
- **被审提交**：`a710321d4ce4e7b60cda138e602b28a628c5fb2e`（分支 `plan-050-dev`，worktree `D:/autostack/.wt/musk-050/auto-musk`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审子代理**：`PLAN-050 Independent Reviewer`（`4e66836e-1988-451e-9d0c-36b4c6757f3e`，只读）

## 已核验通过项

- **逐行语义审计（7/7 模块 vs 固定 RC5）**：
  - `known_event_types.at` vs `known-event-types.ts`：程序化校验全部 **63** 项 `KNOWN_SESSION_EVENT_TYPES` 与 **1** 项 `MESSAGE_PROJECTION_EVENT_TYPES` 逐字且按序一致。
  - `types.at` vs `types.ts`：`SESSION_FORMAT_VERSION = 4`；`session_id` / `session_id_js` 委托 `dsh_brand.index.brand_string`；`session_seq` 与 `session_log_offset` 拒绝 `-0`、负数、`NaN`、`±Infinity`、非整数、超安全范围浮点数与非数值并输出精确 `TypeError`；`i64_to_js_val` 无损保留 `0..=9007199254740991`。
  - `seq_ranges.at` vs `seq-ranges.ts`：非严格递增输入返回浅拷贝；仅长度 >= 3 的递增连续区间编码为 `[start, end]`；`max_entries` 默认 `MAX_SAFE_I64`；`assert_seq_js` 拒绝非安全整数、非有限数与负数；展开长度溢出校验采用 `i64`（无溢出）；`has_range && !is_strictly_increasing_i64(decoded)` 抛出精确 `TypeError`（`-0` 区间边缘见非阻塞 #1）。
  - `request_header.at` vs `request-header.ts`：`canonical_header` 保留 `config`，仅在 `reasoningEffort === true || maxTokens === true` 时保留 `adapterDefaults`，仅在非空数组时保留 `tools`；`header_equals`、`fold_request_header` 语义一致。
  - `tool_history.at` vs `tool-history.ts`：追踪 `headers`、`declared`、`active`、`available`、`has_baseline`/`baseline_seq` 与深度冻结 `history`；在首个 header、`reason === "series"`、`startsSeries === true` 或重声明工具 JSON 不同时重置序列；处理 `headerSeq` 查找、`tool-addition`/`tool-removal`、缺失定义精确报错 `"tool history: missing definition for " + tname`（不污染原状态）及 pre-update fallback 快照。
  - `repair.at` vs `repair.ts`：`TOOL_NOT_STARTED` / `TOOL_OUTCOME_UNKNOWN` 及全部 4 组 `(interrupted|forked) × (started|notStarted)` `CLOSER_TEXT` 逐字一致；`ToolCallRecovery.observe`/`results`、`open_turn_closers`、`interrupted_turn_closers` 均对齐上游序列、时间戳、冻结与 `sourceEventSeqs` 规则。
  - `fork.at` vs `fork.ts`：`build_fork_seed` 切片 `[0..=boundary]`，追加 `session/end-seed`（`inherited: true`），再追加 `open_turn_closers(prefix, { kind: "forked" })`。
- **纯净度与仓库卫生**：`packages/core/session/` 下零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `0.0d / 0.0d`、零 `proxy_set(..., JsVal.of_undefined())`、零 `Str` `<` 比较；全部跨包 `use` 仅经 `<pkg>.index.*`；全部受检文件 LF-only（`crlf=0`）；`wt-guard: clean`。
- **锁文件、映射、`verify.py`、测试与文档**：`upstream/dsh.lock` `[leaves."050"]` 全部 blob SHA 与 `scc_deferred_sources`（`surface.ts`、`preparation.ts`、`index.ts`）精确覆盖全部 10 个上游 `src/*.ts`；全部 7 份 TOML 映射 `missing=[]`、`unlisted_top_fns=[]`；`PLAN_SPECS["050"]` 与 `tests/test_dsh_050_session_core.py`（2 负控 + 4 语义变异）准确完整。
- **复审独立运行命令结果**：
  - `wt-guard.ps1`：`wt-guard: clean — D:\autostack\.wt\musk-050\auto-musk 下无任何 reparse point`（exit 0）
  - `check-source 050`：`check-source PASS plan=050 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=20 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-050-0dxo1d5u`（exit 0）
  - `compare 050`：`compare PASS plan=050 vitest=41/41 auto_cases=4 traces=8 bin_sha256=aad0475f4193429d out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-050-dnpuk1a2`（exit 0，`vitest_pending_count=0`，`type_probe=0`，`trace_steps_compared=8`，`first_diff=null`，`proof.engine="a2r"`，`a2r_dispatches=1`，`legacy_dispatches=0`）

## 非阻塞观察（`non_blocking_findings: 4`）

1. `packages/core/session/src/seq_ranges.at:139-165` — In `decode_seq_ranges`, a range entry containing `-0` (e.g. `[[-0, 2]]`) is converted via `safe_int_to_i64` to `0i64` before looping `session_seq(i64_to_js_val(s))`. In pinned upstream `packages/core/session/src/seq-ranges.ts:60`, `for (let seq = start; seq <= end; seq += 1)` passes `-0` directly to `SessionSeq` on the first iteration, which throws `TypeError: SessionSeq must be a non-negative safe integer, got 0`. Scalar `-0` entries (`[-0]`) are handled correctly because `session_seq(entry)` receives the original `JsVal`.
2. `packages/core/session/src/tool_history.at:100-101, 120-121, 136-137` — Documented A2R `&mut self` inference workaround `.has_baseline = .has_baseline` in `set_header`, `set_declared`, and `add_available` where mutation occurs only via `List.push`/`List.set`. Clearly commented and semantically benign; candidate for cleanup once A2R handles interior list mutation inference.
3. `packages/core/session/src/repair.at:263-265` — `js_same_num(a, b)` compares `safe_int_to_i64(a) == safe_int_to_i64(b)`, which would treat invalid non-number `turn`/`step` values (mapped to `0i64`) as equal to `0`. Benign for valid typed `SessionEvent` inputs.
4. `upstream/maps/packages/core/session/src/{types,request-header,tool-history,repair}.toml` — `[package_imports]` follows the single-table schema used in prior plans (e.g. `PLAN-049` `system-prompt/src/index.toml`), naming each module's primary dep (`dsh_brand`, `dsh_llm`, `util_values`). Secondary cross-package imports in those files (`cosmokit.index.*`, `schemastery.index.*`, `cordis.index.*`, `dsh_brand.index.*` in `repair.at`) are all properly barrel-only and declared in `pac.at`, though not individually listed under `[package_imports]`.
