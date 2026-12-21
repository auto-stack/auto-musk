# PLAN-075 独立复审报告 · `@deepseek-ai/dsh-workspace`

- **最终复审结论**：`PASS`（R1 `FAIL` `1` blocking / `6` non-blocking → 修复 `5261704` → R2 `PASS` `blocking_findings: 0`, `non_blocking_findings: 2`）
- **复审基线**：分支 `plan-075-dev` @ `4de31acba372184e8d11b9c599426fcd7b434678`（R1）→ `5261704bf7e01680d53f8dd9c2450a8e7460883e`（R2，base `main` @ `7e78dd6`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审范围**：`packages/workspace/workspace/pac.at`、`src/{paths,types,workspace_spec,entity,index}.at`（5/5 源文件）、`tests/workspace.spec.at`、`upstream/dsh.lock`、`upstream/maps/packages/workspace/workspace/src/{paths,types,spec,entity,index}.toml`、`tools/dsh/probes/workspace{,-types}.ts`、`tools/dsh/verify.py`（`PLAN_SPECS["075"]`）、`tests/test_dsh_075_workspace.py`、`docs/plans/075-dsh-workspace.md`
- **独立复审会话**：R1 `e924c86e-e7d4-4f39-91c1-bc367ed135a6` · R2 `209b6225-c75a-4030-8c8d-ef4389fddb64`（只读 `self` subagent）

## R1 复审（基线 `4de31ac`）

- **判定**：`VERDICT: FAIL`（`blocking_findings: 1`, `non_blocking_findings: 6`）
- **Blocking**：
  - **[B1]** `packages/workspace/workspace/src/index.at:781-793`（及 `wr_num_val`）：`bootstrap()` 对无会话头的局部记录丢失了 `Date.parse(record.createdAt)` 回退（上游 `packages/workspace/workspace/src/index.ts:873-874`），导致 `wr_map_get(group_rank, path)` 返回 `undefined` 时静默退化为 `0.0d`。
- **Non-Blocking（R1）**：
  - `paths.at`（`ws_is_enoent`）与 `workspace.spec.at`（`clone_val`）残留原始数字 tag 字面量 `6`/`4` 与 `5`/`9`（已在 `5261704` 修复）。
  - `paths.at` `default_workspace_title("C:/", "win32")` 将 `"C:/"` 规范化为 `"C:\\"`（已在 `5261704` 修复）。
  - `index.at` `wr_warn` 仅接受 `TAG_FUNC` 型 `ctx.logger`（保留，对齐 `PLAN-074`）。
  - `index.at` `arch_stop_warn` 未校验 `err.name === "AggregateError"`（已在 `5261704` 修复）。
  - `paths.at` `ws_fs_mkdir` 与 `workspace_spec.at` Zod 错误附带细节（保留）。
  - `index.at` 使用确定性 UTF-16 `ws_str_gt` 替代区域相关的 `localeCompare`（保留）。

## R2 复审（基线 `5261704`）

- **判定**：`VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 2`）
- **核验要点**：
  1. **`[B1]` 已彻底闭环**：
     - `packages/workspace/workspace/src/paths.at:152-238` 新增 `ws_parse_iso_ms`（逆 Hinnant `days_from_civil`），并于 `index.at:46` 重导出；经 Node `Date.parse` 交叉核验，覆盖 UTC、1970 年前（`1969-12-31T23:59:59.999Z`）、闰年（`2000-02-29`, `2024-02-29`）、非闰世纪年（`1900-02-28`）、`0000-01-01`/`0000-02-29`、小数秒（1/3/6 位）、纯日期与正负时区偏移（`+08:00`, `-05:30`, `+0800`）。
     - `packages/workspace/workspace/src/index.at:614-625` 新增 `wr_group_or_created_ms`，在 `wr_bootstrap_loop`（`L795`, `L804`）同时覆盖 `cur_time`/`prev_time`。
     - `packages/workspace/workspace/tests/workspace.spec.at:674-721` 与 `tools/dsh/probes/workspace.ts:375-404` 双端新增无头局部记录排序探针 `partialOrder`（均输出 `["part-new","part-old"]`）；`tests/test_dsh_075_workspace.py:148-153` 新增第 5 项语义变异 `drop-headerless-createdat-fallback` 并通过验证（`3/3 OK`, `1134.833s`）。
  2. **其余 R1 清理已确认**：
     - 全部 `.tag() == <digit>` 原始字面量清零，对齐 `vendor/cosmokit/src/misc.at:5-20`。
     - `default_workspace_title` 保留 Win32 盘符根斜杠（`"C:/"` → `"C:/"`，`"C:\\"` → `"C:\\"`，`"C://"` → `"C:/"`），同时保留 UNC 共享名提取。
     - `arch_stop_warn` 校验 `ename.tag() == TAG_STR && ename.as_str() == "AggregateError" && errs.tag() == TAG_ARRAY`。
  3. **收据与纯净度**：
     - `p075_src_r2/source-check.json`：`plan_id="075"`, `commit="9c2670d3bce5275e0d1610272958121af87787bb"`, `total_manifests=397`, `vendor_manifests=9`, `10` symbols（`+4` `peer_checks`），`scc_deferred_sources=[]`。
     - `p075_cmp_r2/compare-receipt.json`：全部 8 项 exits 为 `0`，`vitest_total_count=84`, `vitest_pending_count=3`, `len(vitest_cases)=81`（3 条原始 `symlink()` Win32 `EPERM` 排除项），`first_diff=None`, `auto_cases == ts_cases` (`4`), `trace_steps_compared=8`, `binary_sha256="b65fb547a872e60f601bff2bf1747322c6ab3917291f5dabbd18adfb6a9580c1"`。
     - `p075_cmp_r2/a2r-proof.json`：`engine="a2r"`, `a2r_dispatches=1`, `legacy_dispatches=0`。
     - `auto-traces.jsonl` 与 `ts-traces.jsonl` 字节级一致（各 `2226` 字节），均含 `"partialOrder":["part-new","part-old"]`。
     - `0` CRLF、`0` `.rs`、`0` `use.rs`、`0` `extern "C"`、`0` `prop_own_value`、`0` 非桶跨包导入、全部 `JsCallable`/`JsProxyHandler` 均为 `2` 字段、`wt-guard: clean`。

### R2 Non-Blocking（2 项）

- **[N1]** `packages/workspace/workspace/src/paths.at:152-238`（`ws_parse_iso_ms`）：非法输入返回 `0.0d` 而非 `NaN`，且对 `Z` 后尾随垃圾与纯小时偏移较宽松（上游 `toISOString()` 记录不受影响）。
- **[N2]** `tools/dsh/probes/workspace.ts:373-379`：`archivedAfterUnarch` 在 `await ctx.fiber.dispose()` 后读取（状态保留故运行等价，后续可提前至 dispose 前捕获）。

## 最终判定

```
VERDICT: PASS
blocking_findings: 0
non_blocking_findings: 2
```
