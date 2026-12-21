# PLAN-075 交付报告 · `@deepseek-ai/dsh-workspace`

- **状态**：已完成并经独立复审通过（R1 `FAIL` → 修复 `5261704` → R2 `VERDICT: PASS`, `blocking_findings: 0`）
- **包名**：`@deepseek-ai/dsh-workspace`（整包闭合 `5/5`；`scc_deferred_sources = []`；解锁 168 个下游包）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **关联文档**：[计划（归档）](../plans/archived/075-dsh-workspace.md) · [复审](../reviews/075-dsh-workspace.md) · [index](../../upstream/maps/packages/workspace/workspace/src/index.toml) / [entity](../../upstream/maps/packages/workspace/workspace/src/entity.toml) / [paths](../../upstream/maps/packages/workspace/workspace/src/paths.toml) / [spec](../../upstream/maps/packages/workspace/workspace/src/spec.toml) / [types](../../upstream/maps/packages/workspace/workspace/src/types.toml)

## 交付内容

- `packages/workspace/workspace/pac.at`：纯 Auto 包定义（`cosmokit`, `schemastery`, `cordis`, `util_crypto`, `dsh_brand`, `dsh_storage`, `dsh_storage_domain`）。
- `packages/workspace/workspace/src/paths.at`：`fully_qualified_workspace_path`、`default_workspace_title`（保留 Win32 盘符根斜杠）、`realpath_normalize`、`ws_iso_from_ms`、`ws_parse_iso_ms`（逆 Hinnant `days_from_civil`）、`ws_now_iso`、`ws_is_enoent`，以及可注入纯 Auto 宿主 VFS 抽象（无原生绑定，已登记于 `paths.toml` `[gaps]`）。
- `packages/workspace/workspace/src/types.at`：`WorkspaceId`、`Workspace`、`SessionActivityKind`、`SessionActivityItem`、`SessionActivity`。
- `packages/workspace/workspace/src/workspace_spec.at`：`workspace_record_schema`、`workspace_domain_state_schema`、`workspace_domain_spec`（`version: 2`, `name: "workspace"`；因 `spec` 为 Auto 保留关键字按 `PLAN-071` 惯例重命名）。
- `packages/workspace/workspace/src/entity.at`：`WorkspaceEntity` 实时只读代理（`id`/`path`/`title`/`createdAt`/`updatedAt`/实时过滤 `sessionIds`）、`setTitle`/`attachSession`/`insertSessionBefore`/`detachSession`/`status`、`WorkspaceMoveInvalidError`、`unchangedSentinel`。
- `packages/workspace/workspace/src/index.at`：`WorkspaceRegistry`（继承 `Service`，`static inject = ['storageDomain', 'sessionPersistence']`，实时代理 `archivedSessionIds`/`pinnedSessionIds`）、两阶段 `pendingMutation` 写入与崩溃恢复、首次 `bootstrap()`（含无头局部记录 `createdAt` 回退）、`initializeDefault`（保留符号链接请求标题）、`archiveSession`/`unarchiveSession`/`pinSession`/`unpinSession` 事件顺序与 4 类领域错误。
- `packages/workspace/workspace/tests/workspace.spec.at`、`tools/dsh/probes/workspace{,-types}.ts`：4 用例 × 2 步 = 8 条双端 trace（含 `partialOrder` 无头局部记录排序校验）。
- `upstream/dsh.lock`（`[leaves."075"]` + 4 `scc_peer_sources`）、5 份映射 TOML（`index.toml` 强制 `cordis.index`，`spec.toml` 强制 `dsh_storage_domain.index`）、`tools/dsh/verify.py`（`PLAN_SPECS["075"]`, `84` 总用例 / Win32 排除 3 条原始 `symlink()` `EPERM` 用例）、`tests/test_dsh_075_workspace.py`（2 负控 + 5 语义变异）。

## 验证结果

| 验证项 | R1 基线（`4de31ac`） | R2 基线（`5261704`） |
|---|---|---|
| `verify.py check-source 075` | PASS（`manifests=397`, `vendor=9`, `symbols=10`） | PASS（`manifests=397`, `vendor=9`, `symbols=10`, `scc_deferred_sources=[]`） |
| `verify.py compare 075` | PASS（`vitest=81/84`, `pending=3`, `traces=8`, `first_diff=null`, `bin_sha256=361bdb56a65a4f7e`） | PASS（`vitest=81/84`, `pending=3`, `type_probe=0`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine=a2r`, `legacy_dispatches=0`, `bin_sha256=b65fb547a872e60f`） |
| `ts-resolved-imports.json` | 覆盖全部 4 份运行时 `.ts`（`index.ts`, `entity.ts`, `paths.ts`, `spec.ts`） | 同左；双端 trace 字节级一致且均含 `"partialOrder":["part-new","part-old"]` |
| `tests/test_dsh_075_workspace.py` | `3/3 OK`（`1275.008s`；4 变异） | `3/3 OK`（`1134.833s`；含第 5 变异 `drop-headerless-createdat-fallback`） |
| `tests/test_dsh_011_verify_contract.py` | `4/4 OK`（`286.480s`） | 未改动 `verify.py`（沿用） |
| 跨计划回归（`074`/`073`/`071`/`027`） | 全部 PASS（`62/62`, `31/31`, `32/32`, `skip(probe)`；均 `traces=8`） | — |
| 纯净度 / 卫生 | `0` `.rs`, `0` `use.rs`, `0` `extern "C"`, `0` `prop_own_value`, `0` CRLF, `wt-guard: clean` | 同左 |
| 独立复审 | `FAIL`（`blocking: 1`, `non_blocking: 6`） | `VERDICT: PASS`（`blocking: 0`, `non_blocking: 2`） |

## 排障记录

1. `case_3` `attachSession("a")` 重复挂载触发 `trap:LangError`：测试替身 `tbl_update` 未用 `try`/`catch` 捕获 `ent_unchanged_sentinel()`，补 `try { ... } catch m { return promise_reject(take_thrown_val(m)) }` 对齐 `dsh-storage-domain` `enqueue` 语义；同步将 `missing row` 改为 `promise_reject`。
2. `workspace.spec.ts` 在 Win32 有 3 条原始 `symlink()` 用例触发 `EPERM`（L216, L387, L1498），按 `PLAN-065` 惯例在 `sys.platform == "win32"` 下通过 `vitest_exclude_names` 排除（`81/84` 通过 / `3` pending），双端 probe 使用 `'junction'` / 宿主 VFS symlink 完整覆盖。
3. `tools/dsh/probes/workspace.ts` 内部子路径导入从 `@deepseek-ai/dsh-workspace/src/paths.ts` 改为 `./rc/packages/workspace/workspace/src/paths.ts` 以匹配 `rc-ts-loader.mjs` 约定。
4. `test_dsh_075_workspace.py` Neg 2 目标从 `index.at` 修正为 `workspace_spec.at`（匹配 `spec.toml` 强制 `dsh_storage_domain.index`）。
5. 依 R1 独立复审补齐 `ws_parse_iso_ms` / `wr_group_or_created_ms` 无头局部记录 `createdAt` 回退、具名 `TAG_*` 常量、Win32 盘符根斜杠保留、`arch_stop_warn` `AggregateError` 名称校验，及对应双端探针与第 5 项语义变异。

## 后续遗留（非阻塞）

见[复审报告](../reviews/075-dsh-workspace.md) R2 `[N1]`–`[N2]`。
