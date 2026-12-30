# PLAN-212 交付报告 · `@deepseek-ai/dsh-api-workspace-files` 宿主文件服务、搜索与变更流（第 1/2 片，Host 4/9 文件）

- **状态**：已完成并归档（2026-12-30）
- **实现提交**：`797f11a`（rebase 前 `f97aec0da4e8349056ff33a6b039511c6e1e8db1`）+ 复审修复 `abfe8c3`（rebase 前 `f748e62f4cf63b44a9f458305c1143360ee801da`）；rebase 至 `cb8b7a7` / `PLAN-180` 后 `git range-diff` 三条提交均为 `=`，归档提交 `e1ceea3 → f21b66a`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **交付范围**：Host 4/9 文件（`packages/api/workspace-files/src/{types,changes,search,index}.at`）；`scc_deferred_sources` 保留 5 份 `src/client/{change-feed,index,provider,remote,types}.ts` 交接 **`PLAN-213`** 整包闭合 9/9
- **号段**：Desktop 直连关键路径 `PLAN-201+`（与并行 `PLAN-180~199` 物理隔离）

## 移植文件与上游 Blob

| Auto 实现 | 上游源 | Blob |
|---|---|---|
| `packages/api/workspace-files/src/types.at` | `packages/api/workspace-files/src/types.ts` | `987324435d32e3f2284804c84cb83cfb700f1f0c` |
| `packages/api/workspace-files/src/changes.at` | `packages/api/workspace-files/src/changes.ts` | `2d38f031a0f389f5867823f2d912b27a130945f0` |
| `packages/api/workspace-files/src/search.at` | `packages/api/workspace-files/src/search.ts` | `d1a316a001f8ea54abbd14148d5a9776e2044e28` |
| `packages/api/workspace-files/src/index.at` | `packages/api/workspace-files/src/index.ts` | `66b25581f3109efebaf1f11135c1eeeb62752e69` |

- `package.json` blob：`1bb78a9b20c6671e9a4adb958a121b76a9e772e8`
- 10 份上游宿主测试 spec：`read`, `read-all`, `read-bytes`, `binary-rpc`, `stat`, `list`, `scope`, `search`, `search-rg`, `changes`（均已登记 `upstream/dsh.lock` 并逐字核对 blob）

## 验证结果

| 检查项 | 结果 |
|---|---|
| `check-source 212` | `PASS plan=212 commit=9c2670d3bce5275e0d1610272958121af87787bb manifests=397 vendor=9 symbols=21` |
| `compare 212` | `PASS plan=212 vitest=179/179 auto_cases=4 traces=8 bin_sha256=5d1cbc7cc15c986d`（`f748e62`；`win32` 下 8 条 pending = 3 条上游 `skipIf` + 5 条 `EPERM` symlink 排除） |
| `tests.test_dsh_212_api_workspace_files` | `test_01`/`test_02`/`test_04` OK；8/8 变异均被 `"TS vs Auto divergence"` 顺序击杀（`max_workers=1`） |
| 差异与纯净度 | 16 个 PLAN-212 新增/改动文件（零改动 `PLAN-163~199`）；`packages/api/workspace-files/` 零 `.rs`、零 CRLF、零 `use.rs` / `extern "C"` / `prop_own_value`、零 junction / `.am`；`wt-guard.ps1` `clean` |
| 独立复审 | Round 1 `FAIL`（3 阻塞）→ `f748e62` 修复 → Round 2 **`VERDICT: PASS`**（`blocking_findings: 0`，`non_blocking_findings: 9`，见[复审](../reviews/212-dsh-api-workspace-files-host.md)） |

## 8/8 变异击杀清单

| 变异名 | 目标文件 | 击杀位置 | 结果 |
|---|---|---|---|
| `index_read_skip_nul_check` | `src/index.at` | `case_1` step 2 `$.nulCode` | 已击杀 |
| `index_locate_allow_symlink` | `src/index.at` | `case_1` step 2 `$.symCode` | 已击杀 |
| `index_readbytes_skip_window_cap` | `src/index.at` | `case_2` step 2 `$.winCode` | 已击杀 |
| `index_readbytes_allow_abs_with_base` | `src/index.at` | `case_2` step 2 `$.absCode` | 已击杀 |
| `index_list_skip_containment` | `src/index.at` | `case_3` step 2 `$.outCode` | 已击杀 |
| `index_list_wrong_truncated` | `src/index.at` | `case_3` step 1 `$.rootTrunc` | 已击杀 |
| `index_search_allow_blank_query` | `src/index.at` | `case_4` step 1 `$.blankCode` | 已击杀 |
| `changes_wrong_ready_kind` | `src/changes.at` | `case_4` step 2 `$.k0` | 已击杀 |

## 关键修复与后续

1. **开发期修复**：
   - `spec` 为 Auto 保留关键字 → 重命名为 `s_spec`（`index.at`、`search.at`）；
   - `List<Str>.pop()` 触发 `source.hof-elem-domain` → 改为 `JsVal.of_array()` + `arr_splice_remove_one`；
   - `TypertRemoteService.create` 默认原型不含子类方法 → 补齐 `inst.set_proto(js_workspace_files_proto())`；
   - `readbytes_range_ok` 与 `fs_read_byte_range` 对 `JS_FLOAT` 调 `.as_int()` 触发 `trap:ObjectMissing` → 统一改用 `wf_to_f64` / `.as_f64()`；
   - Round 1 复审修复 `on_timeout` 传 `timeout_ctl`、`after_init_stat` 与 `search_workspace` 同步 catch 保留错误对象、NB#1/#2/#10 及 `timeoutCode` 探针覆盖。
2. **解锁后续**：下一步推进 **`PLAN-213`**（`@deepseek-ai/dsh-api-workspace-files` Client 5/9 文件，整包闭合 9/9），随后推进 `@deepseek-ai/dsh-api-terminal-controller`。
