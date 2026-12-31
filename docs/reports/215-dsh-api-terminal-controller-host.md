# PLAN-215 交付报告 · `@deepseek-ai/dsh-api-terminal-controller` Host 终端、Agent 句柄与控制器服务（第 2/3 片，闭合 Host 8/16 文件）

- **状态**：已完成并归档（2026-12-31）
- **实现提交**：`9003b9b37032be9d6a7b72db9aea43d12fa592aa`（初始实现）+ `41a8ab3d8f17b124160c7dbf2b4466f1881e04aa`（Round 1 复审修复）（分支 `plan-215-dev`，原基线 `44b56aa`）
- **Rebase 映射**（`git rebase main` 至 `faf2438`，`git range-diff 44b56aa..1ec8d1d main..HEAD` 逐条 `=` 等价）：`9003b9b → de608e6`、`41a8ab3 → 8493baf`、`1ec8d1d → 3bdd94f`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **交付范围**：Host 剩余 3 份源文件（`packages/api/terminal-controller/src/{agent,terminal,index}.at`），与 `PLAN-214` 合计**闭合 Host 8/16**；余下 8 份 `src/client/*.ts` 留作 `scc_deferred_sources` 交接 `PLAN-216`
- **号段**：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-163~199` 物理隔离）

## 移植文件与上游 Blob

| Auto 实现 | 上游源 | Blob |
|---|---|---|
| `packages/api/terminal-controller/src/agent.at` | `packages/api/terminal-controller/src/agent.ts` | `cbb557867f745288b2670607b7aa80db887adcfb` |
| `packages/api/terminal-controller/src/terminal.at` | `packages/api/terminal-controller/src/terminal.ts` | `bb935256a8c01aa353235bc0e6ca7ccd22796578` |
| `packages/api/terminal-controller/src/index.at` | `packages/api/terminal-controller/src/index.ts` | `a782ce8428ccb7d52f8aec16ce666dea4ffaea40` |

- `package.json` blob：`7202f0802824c8b95ebfb289d4689996684b7e08`
- 2 份上游测试 spec：`terminal.spec.ts`（`02eed5c1cd9d539d94c371b35852246e7910f044`）、`controller.spec.ts`（`7318e8f1617f3f0c6a0c35a18bdb6bc486bb6b51`）
- 缺口记录：`upstream/maps/packages/api/terminal-controller/src/terminal.toml` `[gaps]` 记录内嵌纯 Auto 流式 UTF-8 解码器与 headless VT 模拟器（替代 `@xterm/headless` 与 `@xterm/addon-serialize`）

## 验证结果

| 检查项 | 结果 |
|---|---|
| `check-source 214` | `PASS plan=214 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=23` |
| `check-source 215` | `PASS plan=215 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=7` |
| `compare 215` | `PASS plan=215 vitest=117/117 auto_cases=4 traces=8 bin_sha256=0af5945c65401828`（2 项上游 `skipIf` POSIX 真实 shell 测试在 win32 跳过，`total=119`） |
| `tests.test_dsh_215_api_terminal_controller_host` | `Ran 4 tests in 1382.751s, OK`（`test_01`/`test_02`/`test_03`/`test_04` 全绿，8/8 变异全部被 `"TS vs Auto divergence"` 顺序击杀，`max_workers=1`） |
| 差异与纯净度 | 零改动 `PLAN-163~199`；`packages/api/terminal-controller/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`、零 `deps/` / `.am/` / 符号链接；`wt-guard.ps1` `clean` |
| 独立复审 | Round 1 `FAIL`（3 blocking + 5 NB）→ Round 2 **`VERDICT: PASS`**（`blocking_findings: 0`，`non_blocking_findings: 3`，见[复审](../reviews/215-dsh-api-terminal-controller-host.md)） |

## 8/8 变异击杀清单

| 变异名 | 目标文件 | 击杀结果 |
|---|---|---|
| `agent_close_skip_control_check` | `src/agent.at` | 已击杀（`TS vs Auto divergence`） |
| `terminal_skip_typed_takeover` | `src/terminal.at` | 已击杀（`TS vs Auto divergence`） |
| `terminal_wrong_read_only_reason` | `src/terminal.at` | 已击杀（`TS vs Auto divergence`） |
| `terminal_skip_screen_disposed_guard` | `src/terminal.at` | 已击杀（`TS vs Auto divergence`） |
| `index_skip_max_terminals_check` | `src/index.at` | 已击杀（`TS vs Auto divergence`） |
| `index_skip_max_agent_terminals_check` | `src/index.at` | 已击杀（`TS vs Auto divergence`） |
| `index_skip_closed_id_check` | `src/index.at` | 已击杀（`TS vs Auto divergence`） |
| `index_skip_history_cleanup` | `src/index.at` | 已击杀（`TS vs Auto divergence`） |

## 关键修复与后续

1. **开发与复审修复**：
   - 修复 `terminal.at` 中 `bt_advance()` 未同步更新 `raw.revision` 导致 `AgentTerminalHandle.revision` 停留在 `0` 的阻断缺陷，并在双端 `case_4` 增加 `revAdvanced` 断言；
   - 修复 `terminal.at` 中 `agent_write`/`agent_signal` 入队拷贝快照缺陷，改为 `ag_write`/`ag_signal` 执行期从实时 `raw` 读取控制权、`retention` 与 `handle`；
   - 修复 `index.at` 中 `create()` 的 `owner.lifetime.signal` 路径错误，`create()`/`openForAgent()` 中止检查改为返回 `promise_reject(...)`，`rm_hist_done()` 兼容浮点 `0.0d` 并在 warn 日志中补充 `error` 对象；
   - 内嵌纯 Auto VT 的 `vt_put_unit` 跳过 U+FEFF（BOM），与 `@xterm/headless` 输出流保留但屏幕单元忽略的行为对齐。
2. **解锁后续**：下一步推进 **`PLAN-216`**（`@deepseek-ai/dsh-api-terminal-controller` Client 8/16 文件，闭合整包 **16/16**）。
