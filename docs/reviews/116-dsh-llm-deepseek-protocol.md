# PLAN-116 独立复审 · `@deepseek-ai/dsh-llm-deepseek` 协议编解码与流转换（第 2/4 片，7/29）

## R1 复审（FAIL -> 已修复）

- **被审提交**: `feef968`（base `a7ce2d7`）
- **复审子代理**: `3ce19378-7fbe-46c8-b244-12ef4970f94a`
- **结论**: `VERDICT: FAIL`（`blocking_findings: 2`, `non_blocking_findings: 6`）
- **阻塞项与修复（提交 `2c36aaf`）**:
  1. **B1 (`request_extensions.at:71-97` & `request-extensions.toml`)**: `re_safe_stringify` 丢弃了 `toJSON()` 返回值并残留 `__toJSON_throw` 旧注释，且 `request-extensions.toml` 缺少 `[gaps]`。已移除死 `toJSON()` 预遍历与旧注释，并在 `request-extensions.toml` `[gaps]` 如实记录 `js_json_stringify`（`vendor/schemastery/src/index.at:2277-2341`）不调用 `toJSON()`、`depth >= 16` 返回 `"null"`、不对 `BigInt`/getter 抛错的语义差异。
  2. **B2 (`llm-deepseek-protocol.ts:44-45,50` & `llm_deepseek_protocol.spec.at:206-207,212`)**: 双端探针直接从 `LlmError` 顶层读取 `providerRetryAfterMs`、`requestId`、`status`，而非 `LlmError.failure`，导致 Trace 静默丢弃 `d_429`/`id_429`/`s_418`。已修正为读取 `.failure.{providerRetryAfterMs,requestId,status}`。
- **其余非阻塞记录**:
  - `sse.toml` `[gaps]` 已补充非法 UTF-8 续字节/过长编码/代理对/超 `U+10FFFF` 校验差异说明。
  - `transport.at` `tr_get_header` 纯对象回退区分大小写、`tr_parse_retry_after_ms` 未检查 `Number.isFinite`。
  - `messages_api.at` 对无 scheme URL 返回 `""` 而非抛 `TypeError`。
  - `tests/test_dsh_116_llm_deepseek_protocol.py` 中 `serialize_tool_result_order` 实际变异 `tool -> user` role 合并；双端探针未覆盖无效 replay `kind`/`version` 与 `onOmitted` 回退分支。
  - `sse_pop_queue` / `tl_pop_queue` 为 `O(n^2)` 出队。

## R2 复审（PASS）

- **被审提交**: `2c36aaf`（在 `feef968` 上修复，相对 `a7ce2d7` 累计 21 个文件 +3783）
- **复审子代理**: `8ad96860-d42c-471b-b504-8d4829fbe1a8`
- **结论**: `VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 1`）
- **核查要点**:
  1. B1 闭合：`re_safe_stringify` 无残留 `toJSON()`/旧注释，`re_call_0` 仍由 `run_accept` 使用，`request-extensions.toml` `[gaps]` 与 `js_json_stringify_depth` 实际行为一致。
  2. B2 闭合：双端探针均改为读取 `.failure`；直接核验 `C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-116-ifoj8gac\{ts,auto}-traces.jsonl`（逐字节一致，2701 bytes），`case_1` step 2 实时输出 `"d_429":2500,"id_429":"req-123","s_418":418`。
  3. `sse.toml` `[gaps]` 说明准确；21 个变更文件全部为 LF-only，纯 Auto 零 FFI/不安全绑定。
- **非阻塞项**:
  1. `js_json_stringify_depth` 仅在非预期运行时错误时抛异常，`request-extensions.toml` `[gaps]` 已诚实说明 `toJSON()`/循环引用拒绝路径在当前纯 Auto 运行时不被触发。
