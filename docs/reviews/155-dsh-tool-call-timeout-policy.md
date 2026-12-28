# PLAN-155 独立复审 · `@deepseek-ai/dsh-tool-call-timeout-policy`（1/1）

- **复审日期**：2026-12-28
- **被审提交**：`plan-155-dev` @ `d4a758a3e14bb983e805c2c512e021fabc707156`（基线 `b6c252c`）
- **上游锚点**：`D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **结论**：`VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 4`）

## 审计摘要

1. **Diff 与范围**：10 文件（`+1011`，零删除，无 `__pycache__`/`.pyc`），严格限定于 `PLAN-155`。
2. **源码等价（1/1）**：`TOOL_TIMEOUT`、`name`、`inject_services`、`apply` 逐行对齐固定锚点 `9c2670d3`；`tools/execute` 按 `ctx.tools.get(exec.name, exec.agent)?.timeoutMs` 决定透传或挂载 `deadline(exec.signal, timeoutMs, TOOL_TIMEOUT)`，经 `proxy_set` 替换并在同步抛错/异步 resolve/异步 reject 三路均恢复 `exec.signal` 且调用 `[Symbol.dispose]()`，仅在 `timeout_of(d.signal, TOOL_TIMEOUT)` 非空时返回结构化 `ToolTimeoutError`。
3. **纯度与规范**：零 `.rs`、零 CRLF、零禁用 token，跨包导入全部走 `*.index.*` barrel；5 项变异锚点唯一、`ISO_ROOT_DIRS` + `max_workers=1`。

## 非阻塞意见（4）

1. 无预算分支直接 `return promise_resolve(tp_call_0(next_fn, ...))`，同步抛出不会像 `async` 函数那样转为 rejected Promise（正常异步 `next()` 不受影响）。
2. `is_nullable(timeout_ms)` 同时视 `null` 与 `undefined` 为无预算（标准 Auto 可选字段约定）。
3. `dsh_tool_call_timeout_policy.spec.at` 含未使用辅助分支（`next_wait_abort`/`resolve_abort`/`plugin_mount`）。
4. `tp_tool_timeout_result` 中 `tag == 13` 使用 `as_f64().to(Str)`，`tag == 11` 回退 `"0"`（常规整数 `timeoutMs` 走 `tag == 3` 不受影响）。
