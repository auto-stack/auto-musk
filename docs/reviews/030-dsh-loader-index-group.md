---
plan: PLAN-030
plan_id: PLAN-030
plan_revision: 1
stage: review
task_id: T-06
commit: 2972f1911957dfc815a53181384b4a2ec746e38f
reviewed_commit: 2972f1911957dfc815a53181384b4a2ec746e38f
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
non_blocking_findings: 2
reviewer: Independent Reviewer
reviewed_at: 2026-12-17
---

# PLAN-030 独立复审报告 · Loader 解析器、内置适配、入口桶与 Group 包

> **复审结论**：**`outcome: pass`**（第 2 轮复审提交 `2972f1911957dfc815a53181384b4a2ec746e38f`，`blocking_findings: 0`，`non_blocking_findings: 2`；第 1 轮复审提交 `711206eac19d64181c4428c506f015a1ec7a05df` 曾检出 3 项阻塞缺陷，已全部修复并在 `2972f19` 重验全绿）。

- **Plan**：[030-dsh-loader-index-group.md](../plans/archived/030-dsh-loader-index-group.md)
- **Worktree**：`D:/autostack/.wt/musk-030/auto-musk`（分支 `plan-030-dev`）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`：`vendor/loader/src/resolve.ts` blob `6d5aadcf8beb56c883f955d287fd2326152a34ce`、`internal.ts` blob `322fbceb6aaa5df3cbad9d6b32043870bd810802`、`index.ts` blob `ac575274558d6f3b4eeba4c9ad41d4256f4cb942`、`vendor/group/src/index.ts` blob `cf273741597ed234a8a0b51d7e707c42c79963ac`、上游 Vitest `scripts/cordis-loader-resolve.spec.ts` blob `44febb061d2e8216bbfff3fbe2fa78ed748e0e59`）

---

## 1. 两轮独立复审摘要

| 轮次 | 待审提交 | 结论 | 关键发现与处置 |
|---|---|---|---|
| 第 1 轮 | `711206eac19d64181c4428c506f015a1ec7a05df` | `fail` (`blocking_findings: 3`, `non_blocking_findings: 5`) | **B-01**: [`config_runtime.at`](../../vendor/loader/src/config_runtime.at#L1713-L1740) 中 `tree_import_compose_cb` 在无 `loader.internal` 时直接拒绝而非回落至 `resolve_relative_url` / `create_resolve`；**B-02**: `resolve.toml`、`internal.toml`、`index.toml` 缺 `[gaps]` 且 `config/tree.toml` `[gaps]` 陈旧；**B-03**: [`resolve.at`](../../vendor/loader/src/resolve.at) `create_resolve_sync` 仅同步调用 `ResolveHost` 回调，未处理 `JsPromise` 返回或异步拒绝回退。另报告 5 项非阻塞清理 |
| 第 2 轮 | `2972f1911957dfc815a53181384b4a2ec746e38f` | `pass` (`blocking_findings: 0`, `non_blocking_findings: 2`) | 核验 `711206e..2972f19`：**B-01** 修复为当 `loader.internal` 缺席时，`.` 前缀相对路径走 `resolve_relative_url` + `host_import_module`（不建 `.cordis/`），非相对包名走 `create_resolve` -> `t_imp_after_resolve` -> `host_import_module`；**B-02** 补齐 4 份 TOML `[gaps]`；**B-03** 以 `ResolveChainCallable` + `run_create_resolve_from` 混合同步/异步状态机同时支持同步与 `JsPromise` 回调、异步拒绝回退 `undefined`，并在复用 `cache[scope]` 上严格对齐冻结 RC `9c2670d3`（失败域保留缓存 `Promise<undefined>`，`same_cached_promise=false`, `same_cached_fn=true`）；双端探针 `Case 4` 补齐 `multi_scope_distinct`、`mkdir_reject_is_undefined`、`failed_scope_cached_undef` 及 `./rel.mjs` / `probe-bare-pkg` `EntryTree.import` 对照，`first_diff=null` |

---

## 2. 纯 Auto、桶边界与独立复验输出

1. **禁止项扫描**：`rg -n 'use\.rs|extern "C"'` 于 `vendor/loader/`、`vendor/group/` 均返回 0 匹配。
2. **跨包桶边界**：[`vendor/loader/`](../../vendor/loader/src/) 与 [`vendor/group/`](../../vendor/group/src/index.at) 所有跨包 `use` 均严格走 `cosmokit.index.*`、`schemastery.index.*`、`cordis.index.*`、`loader.index.*`（`CROSS_PKG_IMPORTS_OK`）。
3. **`wt-guard`**：`pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-030/auto-musk` 输出 `clean`（无 reparse point）。
4. **独立复审机实测（`2972f19`）**：
   - `check-source 030` -> `PASS`（`commit=9c2670d3bce5 manifests=397 vendor=9 symbols=16`）
   - `compare 030` -> `PASS`（`vitest=5/5`, `auto_cases=4`, `traces=8`, `first_diff=null`, `engine="a2r"`, `legacy_dispatches=0`, `bin_sha256=8f15d84c9da77d46`）
   - `check-source 029` + `compare 029` -> `PASS`（`manifests=397 vendor=9 symbols=15`, `auto_cases=4 traces=8 first_diff=null`）
   - 另在合入前 `tests/test_dsh_030_loader_index_group.py` 执行 `4/4 OK`（`908.906s`），合入 `main` 后复跑全项签收回归。

---

## 3. 遗留非阻塞项（`2`）

1. **[`loader-index-group.ts`](../../tools/dsh/probes/loader-index-group.ts#L267)**：`runCase2` 返回 `ctx` 给未使用的调用位点且未显式 `dispose`（进程随后随 `runCase4` 结束自然退出，零影响）。
2. **`test_dsh_030_loader_index_group.py` 轮次对齐**：第 2 轮独立复审直接执行了 `check-source 030`/`compare 030`/`check-source 029`/`compare 029`（`tests/test_dsh_030_loader_index_group.py` 已在同源码 `2972f19` 跑通 `4/4 OK`，并在 `--ff-only` 落地 `main` 后再度全跑复验）。
