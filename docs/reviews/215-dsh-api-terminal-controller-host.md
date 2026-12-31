# PLAN-215 独立复审记录 · `@deepseek-ai/dsh-api-terminal-controller` Host 终端、Agent 句柄与控制器服务（第 2/3 片，闭合 Host 8/16 文件）

- **审查对象**：`D:/autostack/.wt/musk-215/auto-musk` 分支 `plan-215-dev`
  - Round 1 提交：`9003b9b37032be9d6a7b72db9aea43d12fa592aa`（基线 `44b56aa`）→ **`VERDICT: FAIL`**（`blocking_findings: 3`, `non_blocking_findings: 5`）
  - Round 2 提交：`41a8ab3d8f17b124160c7dbf2b4466f1881e04aa`（父提交 `9003b9b`）→ **`VERDICT: PASS`**（`blocking_findings: 0`, `non_blocking_findings: 3`）
- **独立复审子代理**：`e76389d7-b0c4-457b-85da-579e8d81b303`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`D:/github/deepseek-harness`）

## Round 1 → Round 2 修复与复核

| 编号 | 级别 | 位置与问题 | 修复提交 `41a8ab3` 处理 | Round 2 结论 |
|---|---|---|---|---|
| B1 | Blocking | `index.at` `create()` 误查 `owner.lifetime` 而非 `owner.lifetime.signal` | 改为 `tc_gp(tc_gp(owner.share(), "lifetime"), "signal")` | VERIFIED FIXED |
| B2 | Blocking | `terminal.at` `bt_advance()` 未同步更新 `raw.revision`，导致 `AgentTerminalHandle.getRevision()` / `.revision()` 恒为 `0` | `bt_advance()` 新增 `raw.set_str("revision", JsVal.of_int(ch))`；双端 `case_4` step 1 新增 `revAdvanced` 断言 | VERIFIED FIXED |
| B3 | Blocking | `terminal.at` `agent_write`/`agent_signal` 入队时拷贝静态快照，队列执行时未读取实时 `raw` | `ag_write`/`ag_signal` 改为从实时 `raw` 读取并校验 `bt_require_agent_control(raw.share())` 及 `retention`/`handle`，移除入队拷贝字段 | VERIFIED FIXED |
| NB1 | Non-blocking | `index.at` `create()`/`openForAgent()` 在 `_lifetime.signal` 已中止时同步 `throw` | 改为返回 `promise_reject(tc_abort_reason(lt_sig))` | VERIFIED FIXED |
| NB5 | Non-blocking | `index.at` `rm_hist_done()` 仅判 `TAG_INT == 0` 且 warn 日志缺失 `error` 字段 | 兼容 `TAG_INT == 0` 与有限浮点 `0.0d`，按 `` `rm ended with ${exitCode ?? signal}` `` 构造 `Error` 并写入 `det.error` | VERIFIED FIXED |

## 保留的非阻塞发现（3 项，均来自 Round 1 可选项）

1. `to_i32` 有限浮点截断/饱和语义；
2. 内嵌 UTF-8 解码器对非法 3/4 字节序列的 maximal subpart 边界；
3. 内嵌纯 Auto headless VT 对 `\n` 重置 `cursorX` 及 `CSI 3 J` 清空 scrollback 的可选细节。

（Round 2 未引入任何回归或新阻断项。）

## 复核证据

- `check-source 214`：`PASS`（`manifests=397 vendor=9 symbols=23`）
- `check-source 215`：`PASS`（`manifests=397 vendor=9 symbols=7`）
- `compare 215`：`PASS plan=215 vitest=117/117 auto_cases=4 traces=8 bin_sha256=0af5945c65401828`（2 项上游 `skipIf` POSIX 真实 shell 测试未在 win32 运行）
- `tests.test_dsh_215_api_terminal_controller_host`：`Ran 4 tests in 1382.751s, OK`（8/8 变异全部击杀，`max_workers=1`）
- 纯净度：零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`、零 `deps/` / `.am/` / 符号链接；`wt-guard.ps1` `clean`。
