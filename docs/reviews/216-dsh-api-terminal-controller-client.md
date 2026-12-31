# PLAN-216 独立复审记录 · `@deepseek-ai/dsh-api-terminal-controller` Client（第 3/3 片，8/16 文件，整包闭合 16/16）

- **审查对象**：`D:/autostack/.wt/musk-216/auto-musk` 分支 `plan-216-dev`
  - Round 1 提交：`db957254ae35d0b8130e386a2afcf9cf6a2bd837`（基线 `b6c4288`）→ **`VERDICT: FAIL`**（`blocking_findings: 2`, `non_blocking_findings: 5`）
  - Round 2 提交：`fc799a0050a16758f4d81f4fc3b5df42cd5de399`（父提交 `db95725`）→ **`VERDICT: PASS`**（`blocking_findings: 0`, `non_blocking_findings: 1`）
- **独立复审子代理**：`ab36a8a0-b568-47fa-8280-d3d52a1df328`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`D:/github/deepseek-harness`）

## Round 1 → Round 2 修复与复核

| 编号 | 级别 | 位置与问题 | 修复提交 `fc799a0` 处理 | Round 2 结论 |
|---|---|---|---|---|
| B1 | Blocking | `client/index.at` `ct_release` 将 `releasing_rm` 同时作为 fulfill/reject 回调并吞掉拒绝，导致 `release_warn` 不可达且 `effect_dispose` 丢失拒绝 | 拆分为 `releasing_rm_ok` 与 `releasing_rm_err`（`promise_reject` 透传拒绝） | PASS |
| B2 | Blocking | `client/retention.at` `wh_consume_step` 并列传入 `promise_then(np, step_ok, step_err)`，导致 `step_ok` 内同步抛错绕过 `wh_reject_all` | 改为链式 `promise_then(promise_then(np, step_ok, undefined), undefined, step_err)` | PASS |
| NB1 | Non-blocking | `client/roster.at` `rst_track` 与 `client/model.at` `tv_detach` 同样吞掉 `dispose()` 拒绝 | 均拆分为 `*_ok` / `*_err` 透传拒绝（`roster.at` 补充 `use cordis.index.promise_reject`） | PASS |
| NB2 | Non-blocking | `client/roster.at` `rst_consume_step` 与 `client/model.at` `tv_consume_step` 同为并列 `promise_then` | 均改为链式 `.then(step_ok).catch(step_err)` | PASS |
| NB3 | Non-blocking | `client/model.at` `inner_open_after_retain` 未包裹 `handle[Symbol.asyncIterator]()` 与 `inner.next()` 同步抛错 | 将 `st.att` 提前至 `try` 前，包裹 `try/catch` 并在失败时执行 `tv_inner_cleanup(st)` 后返回 `promise_reject` | PASS |
| NB4 | Non-blocking | `client/inventory.at` `inv_read_impl` 并列传入 `load_ok`/`load_err` | 改为链式 `.then(load_ok).catch(load_err)`（`!result.ok` 路径幂等） | PASS |

## 保留的非阻塞发现（1 项）

1. **`packages/api/terminal-controller/src/client/model.at:136-140`（`tv_trim`）**：覆盖 ASCII 空白、`U+00A0` 与 `U+3000`，省略罕见 Unicode 空白（`U+FEFF`、`U+2000..U+200A`、`U+2028/2029`）。

## 复核证据

- `check-source 214`：`PASS`（`manifests=397 vendor=9 symbols=23`）
- `check-source 215`：`PASS`（`manifests=397 vendor=9 symbols=7`）
- `check-source 216`：`PASS`（`manifests=397 vendor=9 symbols=19`）
- `compare 216`：`PASS plan=216 vitest=116/116 auto_cases=4 traces=8 bin_sha256=745a06e6569845b4`
- `tests.test_dsh_216_api_terminal_controller_client`：`Ran 4 tests in 3629.053s, OK`（8/8 变异全部被击杀，`max_workers=1`）
- 纯净度与隔离：零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`、零 `deps/` / `.am/` / 符号链接；`wt-guard.ps1` `clean`；零改动 `PLAN-163~199`。
