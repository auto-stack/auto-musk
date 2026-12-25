# PLAN-122 交付报告 · `@deepseek-ai/dsh-host-webserver`（2/2）

- **交付日期**：2026-12-25
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-122-dev` @ `962b656`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[122-dsh-host-webserver.md](../reviews/122-dsh-host-webserver.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 4`）

## 交付内容

| 上游文件 | Blob | Auto 目标 | 来源映射 |
|---|---|---|---|
| `packages/host/webserver/src/injections.ts` | `79734fd34a2bb08a20fe903460749b0615795b20` | `packages/host/webserver/src/injections.at` | `upstream/maps/packages/host/webserver/src/injections.toml` |
| `packages/host/webserver/src/index.ts` | `6d613e8a4982470dffb75a3a02ccf07470f0f677` | `packages/host/webserver/src/index.at` | `upstream/maps/packages/host/webserver/src/index.toml` |

`@deepseek-ai/dsh-host-webserver` 全部 **2/2** 源文件已以纯 Auto 落地，`upstream/dsh.lock` 中 `leaves."122".scc_deferred_sources = []`。Node `http`/`https`/TLS/gzip/upgrade 传输层与 `schemastery` transform 回调派发已在 `index.toml` `[gaps]` 中显式记录，并由上游 Vitest `19/19` 覆盖。

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 122` | PASS（`manifests=397 vendor=9 symbols=9`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 122` | PASS（`vitest=19/19 auto_cases=4 traces=8 bin_sha256=b56e2aa4cbb30a99`） |
| 负向篡改与变异击杀 | `python -B -m unittest -v tests/test_dsh_122_host_webserver.py` | `Ran 4 tests in 913.935s OK`（`test_01` / `test_02` / `test_03` 5/5 变异击杀 / `test_04` 全绿） |

## 执行期间修复

1. 双端探针 `case_2` 改为每个 `WebServer` 使用独立 `Context`（避免根上下文重复注册 `webServer` 服务）。
2. 双端探针补齐 `ALL_SPEC_PASS|4` 结束标记。
3. `packages/host/webserver/src/index.at` 与 `tests/dsh_host_webserver.spec.at`：`impl JsCallable for ...` 改为 `type ... as JsCallable`，单行化 `&&`/`+` 续行，保留关键字 `loop` 改名为 `is_loop`，`.required()` 改为 `.required(true)`。
4. `ws_validate_host_cb` 改用 `schemastery.index.throw_js_error` 并对齐 `take_thrown_error`/`take_thrown_val`，同时修正 8 处 `new_error_with_stack(message, stack)` 参数顺序。

## 后续工作

- `PLAN-123`～`124`：`@deepseek-ai/dsh-deepseek-account`（8/8）
- `PLAN-125`：`@deepseek-ai/dsh-llm-deepseek-account`（2/2）
