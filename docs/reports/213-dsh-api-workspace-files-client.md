# PLAN-213 交付报告 · `@deepseek-ai/dsh-api-workspace-files` 客户端变更订阅、资源提供者与入口（第 2/2 片，整包闭合 9/9）

- **状态**：已完成并归档（2026-12-30）
- **实现提交**：`5a52ca6`（rebase 前 `b86b09b553f3ff49ba1503a9054021a6b7e5f298`）；rebase 至 `4966fff` / `PLAN-182` 后 `git range-diff` 两条提交均为 `=`，归档提交 `59d6c18 → d65b4ca`（补记 SHA 映射前）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **交付范围**：Client 5/9 文件（`packages/api/workspace-files/src/client/{types,remote,change_feed,provider,index}.at`）；闭合 `PLAN-212` 遗留 `scc_deferred_sources`（`leaves."213".scc_deferred_sources = []`），**`@deepseek-ai/dsh-api-workspace-files` 整包闭合 9/9**
- **号段**：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-163~199` 物理隔离）

## 移植文件与上游 Blob

| Auto 实现 | 上游源 | Blob |
|---|---|---|
| `packages/api/workspace-files/src/client/types.at` | `packages/api/workspace-files/src/client/types.ts` | `726862ae1a6d3d03eb674da783c6099fd103689b` |
| `packages/api/workspace-files/src/client/remote.at` | `packages/api/workspace-files/src/client/remote.ts` | `d1be9c197a9965cff731a6c2af0b1f3195efb100` |
| `packages/api/workspace-files/src/client/change_feed.at` | `packages/api/workspace-files/src/client/change-feed.ts` | `cf43b68b6c5080e2cd641d62be0870a02a807f4d` |
| `packages/api/workspace-files/src/client/provider.at` | `packages/api/workspace-files/src/client/provider.ts` | `b31db9987725345bf43f1ec8e2e8d03f004741cd` |
| `packages/api/workspace-files/src/client/index.at` | `packages/api/workspace-files/src/client/index.ts` | `687580a7a34ec27f6a464a3a6c4b214bca386960` |

- `package.json` blob：`1bb78a9b20c6671e9a4adb958a121b76a9e772e8`
- 4 份上游客户端测试 spec：`apply.client.spec.ts`、`change-feed.client.spec.ts`、`host-path.client.spec.ts`、`provider.client.spec.ts`（均已登记 `upstream/dsh.lock`）

## 验证结果

| 检查项 | 结果 |
|---|---|
| `check-source 212` | `PASS plan=212 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=21` |
| `check-source 213` | `PASS plan=213 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=13` |
| `compare 213` | `PASS plan=213 vitest=68/68 auto_cases=4 traces=8 bin_sha256=018cea8b818c7cc5` |
| `tests.test_dsh_213_api_workspace_files_client` | `Ran 4 tests in 2169.797s, OK`（`test_01`/`test_02`/`test_03`/`test_04` 全绿，8/8 变异均被 `"TS vs Auto divergence"` 顺序击杀，`max_workers=1`） |
| 差异与纯净度 | 18 个 PLAN-213 新增/改动文件（零改动 `PLAN-163~199`）；`packages/api/workspace-files/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`、零 `deps/` / `.am/` / 符号链接；`wt-guard.ps1` `clean` |
| 独立复审 | Round 1 **`VERDICT: PASS`**（`blocking_findings: 0`，`non_blocking_findings: 5`，见[复审](../reviews/213-dsh-api-workspace-files-client.md)） |

## 8/8 变异击杀清单

| 变异名 | 目标文件 | 击杀结果 |
|---|---|---|
| `cf_skip_backslash_norm` | `src/client/change_feed.at` | 已击杀（`TS vs Auto divergence`） |
| `cf_skip_refresh_on_reconnect` | `src/client/change_feed.at` | 已击杀（`TS vs Auto divergence`） |
| `cf_wrong_absent_kind` | `src/client/change_feed.at` | 已击杀（`TS vs Auto divergence`） |
| `cf_skip_open_after_wait` | `src/client/change_feed.at` | 已击杀（`TS vs Auto divergence`） |
| `provider_wrong_unsupported_code` | `src/client/provider.at` | 已击杀（`TS vs Auto divergence`） |
| `provider_skip_dup_version_dedup` | `src/client/provider.at` | 已击杀（`TS vs Auto divergence`） |
| `provider_skip_absent_dedup` | `src/client/provider.at` | 已击杀（`TS vs Auto divergence`） |
| `client_wrong_inject_service` | `src/client/index.at` | 已击杀（`TS vs Auto divergence`） |

## 关键修复与后续

1. **开发期修复**：
   - 修正 `tools/dsh/probes/dsh-api-workspace-files-client.ts` 中 `new ChangeFeed(remote as never)`；
   - 按 `PLAN-211` 约定调整 `dsh-api-workspace-files-client-types.ts`，避开原始 RC 缺失的生成声明 `@deepseek-ai/dsh-api-workspace-files/remote` 与 `.tsx` 依赖 `@deepseek-ai/dsh-client-ui-renderer`；
   - 将 `tools/dsh/verify.py` `"213"` 的 `expected_vitest_count` 固定为实测 `68`（`pending=0`）；
   - 修复 `cf_follower_next` 中 `while true` + `continue` 触发的 A2R `verify.block-structure` 不可达块错误，改为结构化 `while !found` 循环；
   - 强化 `case_3`（改为可变当前 stat 单元 `curStat`/`c3st.cur` + 在途 `it.next()`/`flush()` 断言 `callsAfterDupV1: 1` 与 `callsAfterDupAbsent: 3`），击杀原先存活的 `provider_skip_dup_version_dedup` 变异。
2. **解锁后续**：`@deepseek-ai/dsh-api-workspace-files` 整包闭合 9/9，下一步推进用户选定顺序二：**`@deepseek-ai/dsh-api-terminal-controller`**（`PLAN-214`，16 src / 12 tests）。
