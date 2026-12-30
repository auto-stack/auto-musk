# PLAN-214 交付报告 · `@deepseek-ai/dsh-api-terminal-controller` Host 基础模块（第 1/3 片，5/16 文件）

- **状态**：已完成并归档（2026-12-30）
- **实现提交**：`630e0c7de3357bc7980dd120306d9c0446e51ad7`（分支 `plan-214-dev`，基线 `2de8732`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **交付范围**：Host 基础 5/16 文件（`packages/api/terminal-controller/src/{types,screen,shells,stream,retention}.at`）；余下 `src/{terminal,agent,index}.ts` 与 8 份 `src/client/*.ts` 留作 `scc_deferred_sources` 交接后续切片
- **号段**：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-163~199` 物理隔离）

## 移植文件与上游 Blob

| Auto 实现 | 上游源 | Blob |
|---|---|---|
| `packages/api/terminal-controller/src/types.at` | `packages/api/terminal-controller/src/types.ts` | `182d968c3718f41ece7f50ebb1507e2dac0b7c5b` |
| `packages/api/terminal-controller/src/screen.at` | `packages/api/terminal-controller/src/screen.ts` | `2a9f1cf778482c41bc86eed084678a191cff168e` |
| `packages/api/terminal-controller/src/shells.at` | `packages/api/terminal-controller/src/shells.ts` | `73267baba50f8c316902a9133c7cf4566c2757ee` |
| `packages/api/terminal-controller/src/stream.at` | `packages/api/terminal-controller/src/stream.ts` | `d3b33dc922584cb403dfdea85ed92f92cc6f5570` |
| `packages/api/terminal-controller/src/retention.at` | `packages/api/terminal-controller/src/retention.ts` | `80a70bceef0a827f354b34c139ed8008f45ccf87` |

- `package.json` blob：`7202f0802824c8b95ebfb289d4689996684b7e08`
- 3 份上游测试 spec：`retention.spec.ts`、`screen.spec.ts`、`stream.spec.ts`（含真实 `@xterm/headless` 测试）

## 验证结果

| 检查项 | 结果 |
|---|---|
| `check-source 214` | `PASS plan=214 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=23` |
| `compare 214` | `PASS plan=214 vitest=31/31 auto_cases=4 traces=8 bin_sha256=67d76020011d22a6` |
| `tests.test_dsh_214_api_terminal_controller_core` | `Ran 4 tests in 1952.281s, OK`（`test_01`/`test_02`/`test_03`/`test_04` 全绿，8/8 变异全部被 `"TS vs Auto divergence"` 顺序击杀，`max_workers=1`） |
| 差异与纯净度 | 18 个 PLAN-214 新增/改动文件（零改动 `PLAN-163~199`）；`packages/api/terminal-controller/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`、零 `deps/` / `.am/` / 符号链接；`wt-guard.ps1` `clean` |
| 独立复审 | Round 1 **`VERDICT: PASS`**（`blocking_findings: 0`，`non_blocking_findings: 7`，见[复审](../reviews/214-dsh-api-terminal-controller-core.md)） |

## 8/8 变异击杀清单

| 变异名 | 目标文件 | 击杀结果 |
|---|---|---|
| `screen_skip_wrap_join` | `src/screen.at` | 已击杀（`TS vs Auto divergence`） |
| `screen_skip_byte_bound` | `src/screen.at` | 已击杀（`TS vs Auto divergence`） |
| `shells_wrong_pwsh_arg` | `src/shells.at` | 已击杀（`TS vs Auto divergence`） |
| `shells_swallow_all_errors` | `src/shells.at` | 已击杀（`TS vs Auto divergence`） |
| `stream_skip_overflow_guard` | `src/stream.at` | 已击杀（`TS vs Auto divergence`） |
| `stream_skip_finish_drain` | `src/stream.at` | 已击杀（`TS vs Auto divergence`） |
| `retention_ignore_holders` | `src/retention.at` | 已击杀（`TS vs Auto divergence`） |
| `retention_wrong_unavailable_code` | `src/retention.at` | 已击杀（`TS vs Auto divergence`） |

## 关键修复与后续

1. **开发期修复**：
   - 将 `screen.at` 中 Auto 保留关键字参数 `from`/`to` 重命名为 `start_row`/`end_row`，`sc_to_int` 改用 `v.as_int()` / `v.as_f64().to(i32)`；
   - 修复 `retention.at` 中 `obs_fallback` 的列表字面量为显式 `List<JsVal>.new()`；
   - 修正 `dsh_api_terminal_controller_core.spec.at` `case_3` 中 `'{"type":"output","sequence":1,"data":"终端"}'` 的 UTF-8 字节上限（`44` → `46` 字节）；
   - 将 `tools/dsh/verify.py` `"214"` 的 `expected_vitest_count` 固定为实测 `31`（`pending=0`）。
2. **解锁后续**：下一步推进 **`PLAN-215`**（`@deepseek-ai/dsh-api-terminal-controller` Host 剩余 `src/{terminal,agent,index}.ts`，闭合 Host 8/16）。
