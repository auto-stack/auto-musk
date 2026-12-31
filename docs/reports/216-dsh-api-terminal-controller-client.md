# PLAN-216 交付报告 · `@deepseek-ai/dsh-api-terminal-controller` Client（第 3/3 片，8/16 文件，整包闭合 16/16）

- **状态**：已完成并归档（2026-12-31）
- **实现提交**：`db957254ae35d0b8130e386a2afcf9cf6a2bd837`（初始实现）+ `fc799a0050a16758f4d81f4fc3b5df42cd5de399`（Round 1 复审修复）（分支 `plan-216-dev`，原基线 `b6c4288`）
- **Rebase 映射**（`git rebase main` 至 `cd9eb79`，`git range-diff b6c4288..4db2fe1 main..HEAD` 逐条 `=` 等价）：`db95725 → 265bc62`、`fc799a0 → 6453136`、`4db2fe1 → 73cdc50`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **交付范围**：Client 全部 8 份源文件（`packages/api/terminal-controller/src/client/{shell_preference,bindings,close_requests,retention,inventory,roster,model,index}.at`），`scc_deferred_sources = []`，**闭合 `@deepseek-ai/dsh-api-terminal-controller` 整包 16/16**（`packages/api/*` 达成 **7/9**）
- **号段**：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-163~199` 物理隔离）

## 移植文件与上游 Blob

| Auto 实现 | 上游源 | Blob |
|---|---|---|
| `src/client/shell_preference.at` | `src/client/shell-preference.ts` | `8e8a4615914475fbd9a51d84f211fe91411a041a` |
| `src/client/bindings.at` | `src/client/bindings.ts` | `89540f68354bb8a644d05b9704602a59220b33a7` |
| `src/client/close_requests.at` | `src/client/close-requests.ts` | `f91581a4b5b617c7891ae76976e55d706071353a` |
| `src/client/retention.at` | `src/client/retention.ts` | `0f12306582f0a4a79d523059e895ac64be8a4641` |
| `src/client/inventory.at` | `src/client/inventory.ts` | `ec2970b681c556389fd1cece103b1e63410d02f2` |
| `src/client/roster.at` | `src/client/roster.ts` | `35a73bff10351b2082ccab5e69bbcbdfd83c2281` |
| `src/client/model.at` | `src/client/model.ts` | `b1a87d8ae0ef4b0c3114ada4620c2dab1490eb7c` |
| `src/client/index.at` | `src/client/index.ts` | `e9fa8af7305d796bf1da82fafa243d824702a60b` |

- `package.json` blob：`7202f0802824c8b95ebfb289d4689996684b7e08`
- 6 份上游 Client 测试 spec：
  - `bindings.client.spec.ts`（`a7430d102724cf46e858e7575160759184b4efbb`）
  - `inventory.client.spec.ts`（`64accb0f12c6dbdccddc044a5b7eb99bfea3b4e0`）
  - `model.client.spec.ts`（`6594514dbf7aa16abf27b633f2bf38d9c70062c4`）
  - `recovery.client.spec.ts`（`6c6ea3e55fc0b7335fef1f9d785e681a7e8a92f9`）
  - `retention.client.spec.ts`（`11a87f3fe114ad2b41cb7b7a2d76067f04da65ee`）
  - `roster.client.spec.ts`（`161b187193c85c571c9bff6d8de9d6d50e72cd0e`）
- 缺口记录：浏览器全局 `localStorage` 与 `console.error` 经由 `client/shell_preference.at` 的纯 Auto 可注入宿主钩子提供（已记录于 `shell-preference.toml` / `bindings.toml` / `close-requests.toml` 的 `[gaps]`）。

## 验证结果

| 检查项 | 结果 |
|---|---|
| `check-source 214` | `PASS plan=214 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=23` |
| `check-source 215` | `PASS plan=215 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=7` |
| `check-source 216` | `PASS plan=216 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=19` |
| `compare 216` | `PASS plan=216 vitest=116/116 auto_cases=4 traces=8 bin_sha256=745a06e6569845b4`（TS 类型探针绕过缺失生成声明 `/remote` 检查其余模块，PASS） |
| `tests.test_dsh_216_api_terminal_controller_client` | `Ran 4 tests in 3629.053s, OK`（`test_01`/`test_02`/`test_03`/`test_04` 全绿，8/8 变异全部被 `"TS vs Auto divergence"` 顺序击杀，`max_workers=1`） |
| 差异与纯净度 | 零改动 `PLAN-163~199`；`packages/api/terminal-controller/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`、零 `deps/` / `.am/` / 符号链接；`wt-guard.ps1` `clean` |
| 独立复审 | Round 1 `FAIL`（2 blocking + 5 NB）→ Round 2 **`VERDICT: PASS`**（`blocking_findings: 0`，`non_blocking_findings: 1`，见[复审](../reviews/216-dsh-api-terminal-controller-client.md)） |

## 8/8 变异击杀清单

| 变异名 | 目标文件 | 击杀结果 |
|---|---|---|
| `bindings_skip_id_validation` | `src/client/bindings.at` | 已击杀（`TS vs Auto divergence`） |
| `close_requests_skip_key_match` | `src/client/close_requests.at` | 已击杀（`TS vs Auto divergence`） |
| `retention_skip_failed_check` | `src/client/retention.at` | 已击杀（`TS vs Auto divergence`） |
| `inventory_skip_roster_prune` | `src/client/inventory.at` | 已击杀（`TS vs Auto divergence`） |
| `roster_skip_latest_replay` | `src/client/roster.at` | 已击杀（`TS vs Auto divergence`） |
| `model_skip_input_byte_limit` | `src/client/model.at` | 已击杀（`TS vs Auto divergence`） |
| `model_skip_ack_refusal_readonly` | `src/client/model.at` | 已击杀（`TS vs Auto divergence`） |
| `index_skip_session_not_found_swallow` | `src/client/index.at` | 已击杀（`TS vs Auto divergence`） |

## 关键修复与后续

1. **变异与复审驱动的真实缺陷修复**：
   - 首轮变异测试中 `index_skip_session_not_found_swallow` 捕获 `ct_cleanup` 使用并列 `promise_then(work_p, cleanup_ok, cleanup_err)` 导致 `remote.close` 失败值未流入 `cleanup_err`，改为链式 `.then(cleanup_ok).catch(cleanup_err)` 后精确击杀（`failCount3: 1` vs `0`）；
   - Round 1 复审进一步修复 `ct_release`、`rst_track`、`tv_detach` 的 `.finally()` 拒绝透传，以及 `wh_consume_step`、`rst_consume_step`、`tv_consume_step`、`inv_read_impl` 的链式 `.then().catch()` 和 `inner_open_after_retain` 的同步异常清理。
2. **解锁后续**：`@deepseek-ai/dsh-api-terminal-controller` 整包 **16/16** 已闭合（`packages/api/*` 达成 **7/9**）；下一步推进 **`packages/api/session-controller`**（`PLAN-217`），随后闭合 `remotes`。
