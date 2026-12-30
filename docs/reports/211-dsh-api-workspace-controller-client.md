# PLAN-211 交付报告 · `@deepseek-ai/dsh-api-workspace-controller` 客户端模型、服务与重连流（第 2/2 片，整包闭合 10/10）

- **状态**：已完成并归档（2026-12-30）
- **实现提交**：`f75d415`（rebase 前 `47754617721dfdfdf15a496576805aefce21b5f1`；rebase 至 `5d67061` / `PLAN-179` 后 `git range-diff` 两条提交均为 `=`，归档提交 `02fd4f6 → 7d8dc09`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **交付范围**：Client 3/10 文件（`packages/api/workspace-controller/src/client/{model,service,index}.at`）；闭合 `PLAN-210` 遗留 `scc_deferred_sources`（`scc_deferred_sources = []`），**整包闭合 `@deepseek-ai/dsh-api-workspace-controller` 10/10**
- **号段**：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-179~199` 物理隔离）

## 移植文件与上游 Blob

| Auto 实现 | 上游源 | Blob |
|---|---|---|
| `packages/api/workspace-controller/src/client/model.at` | `packages/api/workspace-controller/src/client/model.ts` | `779ffb16163d72fb98558af1116d6a543f831b3b` |
| `packages/api/workspace-controller/src/client/service.at` | `packages/api/workspace-controller/src/client/service.ts` | `637cc4e57ab3acde119e0f42ebdb7767f23289e1` |
| `packages/api/workspace-controller/src/client/index.at` | `packages/api/workspace-controller/src/client/index.ts` | `3bbf4670a0d3dce459bd566d47b7b501e20f81f0` |

- `package.json` blob：`e74ada7ab73723296761dcc99262dca4c9ebb0e2`
- 2 份上游客户端测试 spec blob：
  - `model.client.spec.ts`：`9660b2ead877c41ea9d70bce8169f791c2c6fcef`
  - `transport.client.spec.ts`：`b1d6ca2a9b4c5d49375095001258a42d6a9f3eb8`

## 验证结果

| 检查项 | 结果 |
|---|---|
| `check-source 210` | `PASS plan=210 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=37` |
| `check-source 211` | `PASS plan=211 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=15` |
| `compare 211` | `PASS plan=211 vitest=38/38 auto_cases=4 traces=8 bin_sha256=a2360ef9b1dfa750`（初版探针；补充 `w1TitleAfterStale` 后经 `test_04_compare_full` 复验 PASS） |
| `tests.test_dsh_211_api_workspace_controller_client` | `Ran 4 tests in 2024.594s — OK`（`test_01`/`test_02`/`test_03` 8/8 变异击杀/`test_04` 全绿） |
| 差异与纯净度 | 14 个 PLAN-211 新增/改动文件（`+2811` 行）；`packages/api/workspace-controller/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`、零 junction / `.am`；`wt-guard.ps1` `clean` |
| 独立复审 | Round 1 一次通过 **`VERDICT: PASS`**（`blocking_findings: 0`，`non_blocking_findings: 5`，见[复审](../reviews/211-dsh-api-workspace-controller-client.md)） |

## 8/8 变异击杀清单

| 变异名 | 目标文件 | 验证不变量 | 结果 |
|---|---|---|---|
| `model_upsert_ignores_older_ts` | `src/client/model.at` | 忽略过期 `updatedAt` 的 `upsertView`（由 `case_1` `w1TitleAfterStale` 捕获） | 已击杀 |
| `model_delete_skips_tombstone` | `src/client/model.at` | `delete` 写入 `removedIds` 墓碑阻止僵尸视图复活 | 已击杀 |
| `model_archive_keeps_pin` | `src/client/model.at` | `archiveSession` 成功后同步移出 `pinnedSessionIds` | 已击杀 |
| `model_order_skips_optimistic` | `src/client/model.at` | `insertBefore` 立即应用乐观排序 | 已击杀 |
| `service_create_wrong_error_name` | `src/client/service.at` | `WorkspaceCreateError.name === "WorkspaceCreateError"` | 已击杀 |
| `service_archive_wrong_msg_prefix` | `src/client/service.at` | `WorkspaceArchiveError` 消息前缀 `"workspace session archive failed"` | 已击杀 |
| `index_wrong_inject_service` | `src/client/index.at` | `inject` 含 `"remote.workspace"` | 已击杀 |
| `index_wrong_ended_error_type` | `src/client/index.at` | 已接受流结束返回 `RemoteStreamCarrierError` | 已击杀 |

## 关键实现与闭环

1. **整包闭合 10/10（Host 37 + Client 15 = 52 符号）**：`ClientWorkspaceModel`（微任务合批、`delete` 立即通知、墓碑过滤、乐观排序与回滚、archive/pin 竞态代数、`replaceBaseline` 递增全部 3 个计数器、失败状态机与非 `RemoteError` 重抛）、`WorkspaceController`（`Service.define_subclass` + `Service.construct`、`WorkspaceCreateError`/`WorkspaceArchiveError` 及全命令错误前缀）与 `client/index.at`（`inject`、`create_workspace_state_stream`、详尽帧分发、`apply` 与 `effect` 清理）。
2. **修复记录**：
   - `case_4` 原先通过 `proxy_set(cjs, "effect", ...)` 覆盖 Cordis mixin，经 `op_mixin_set` → `with_props(recv, fiber)` 未写入 `fiber.effect`；改为直接写 `fiber.effect` 并在双端探针 `c4_next` 补齐 `generation: 0`。
   - 首轮变异测试中 `model_upsert_ignores_older_ts` 因 `case_1` 紧接着覆盖 `w1` 而存活；在双端探针 `case_1` 的过期与新鲜 `upsertView` 之间采样 `w1TitleAfterStale` 后 8/8 全部击杀。
3. **解锁后续**：`@deepseek-ai/dsh-api-workspace-controller` 已整包闭合；Desktop 核心控制器下一步推荐推进 **`PLAN-212`**（`@deepseek-ai/dsh-api-terminal-controller` 16 源文件，或 `@deepseek-ai/dsh-api-workspace-files` 9 源文件），随后衔接 `api/session-controller` 与 `api/remotes`。
