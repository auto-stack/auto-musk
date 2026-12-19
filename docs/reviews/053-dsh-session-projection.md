# PLAN-053 独立复审报告 · `@deepseek-ai/dsh-session-projection` 会话投影注册表、驱动引擎与检查点恢复

- **复审结论**：**`PASS`**（R1 `FAIL`、`blocking_findings: 1` → R2 **`PASS`**、`blocking_findings: 0`）
- **blocking_findings**：`0`
- **non_blocking_findings**：`4`
- **被审提交**：
  - R1 基线：`a278f69fa28af420ee75f3a7e0a8f14b5ffa5e69`（`plan-053-dev`）
  - R2 修复：`21a2561df1be7c4c8892f1c8f09f6ed35cc8da5b`（`plan-053-dev`，delta `a278f69..21a2561`）
- **冻结上游**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`）
- **复审子代理**：`PLAN-053 Independent Reviewer`（`0fd72a27-9ed9-4be4-9ed9-a0637eb8f67c`，只读）

## R1 阻塞项与 R2 修复核验

1. **B1 已解决（`TAG_FLOAT` / `TAG_POS_INF` / `TAG_NEG_INF` 常量错误）**：
   - `packages/session/session-projection/src/index.at:46-50` 修正为 `TAG_FLOAT = 13`、`TAG_POS_INF = 14`、`TAG_NEG_INF = 15`（对齐 `vendor/cosmokit/src/misc.at:17-19`）。
   - `packages/session/session-projection/tests/session_projection.spec.at:36-37` 修正为 `TAG_FLOAT = 13`。
   - 双端探针（`tools/dsh/probes/session-projection.ts:293-303` 与 `session_projection.spec.at:773-787`）在 `case_4` step 1 新增 `floatVerErr`（`stateVersion: 1.5`）与 `infVerErr`（`stateVersion: Infinity`）回归断言，双端字节级一致：
     - `floatVerErr`: `"session projection \"floatver\" stateVersion must be a non-negative integer, got 1.5"`
     - `infVerErr`: `"session projection \"infver\" stateVersion must be a non-negative integer, got Infinity"`

## 已核验通过项

- **`types.at` vs `types.ts`**：全部 6 项导出类型在 `index.at:30-35` 完整再导出。
- **`index.at` 语义与契约**：`js_same_value`、`deep_clone_json`、`register()` 可调用 Promise（`[Symbol.toStringTag] = "Promise"`、`stateVersion` 校验、`refs` 引用计数、版本/摘要冲突文案、`await` 交接 + `assertActive()`、早期释放与未观察拒绝日志）、`stateOf()`（warn-once 与 `materialize_cells`）、`onChanged()` / `onEventChanged()`、`snapshot()` / `cachedSnapshot()` / `summaryKeys()`（稳定缓存集合）、`checkpoint()`（含已释放前驱与深拷贝）、`restoreFloor()`、`viewCheckpoint()`、`restore()` / `hydrate()`、`drive()` / `session/created`（`finally` 事件级投递）及 `ctx_root_id_of` / `owner_ctx_of`。
- **纯净度与仓库卫生**：`packages/session/session-projection/` 零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `TODO`/`FIXME`/`HACK`/`XXX`；`src/*.at` 与 `tests/*.at` 全部跨包 `use` 仅经 `.index.*`；`ProjCallable` 与 `TestCallable` 均仅 2 字段；全部受检文件 LF-only（`0` CRLF）；`wt-guard: clean`。
- **锁文件、映射、探针与测试**：`upstream/dsh.lock` `[leaves."053"]` `scc_deferred_sources == []`，4 个 blob 哈希与 `git ls-tree` 精确一致；`index.toml` 61/61 顶层 `fn` 完整映射（`missing=[]`、`extra=[]`），4 条 `[[tests]]` 标题均存在于 `registry.spec.ts`；`PLAN_SPECS["053"]`（4 份上游单测，`81/81`）一致。
- **R2 独立运行命令结果（`21a2561`）**：
  - `wt-guard.ps1`：`wt-guard: clean — D:\autostack\.wt\musk-053\auto-musk 下无任何 reparse point`
  - `check-source 053`：`check-source PASS plan=053 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=16 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-053-t5kvbg6d`（exit 0）
  - `compare 053`：`compare PASS plan=053 vitest=81/81 auto_cases=4 traces=8 bin_sha256=6f3e175a91b8bd30 out=C:\Users\zhaop\AppData\Local\Temp\auto-musk-dsh-053-obrkdn99`（exit 0）

## 非阻塞观察（`non_blocking_findings: 4`）

1. **NB1**：`json_quote_str`（`index.at:311-341`）与 `json_str`（`session_projection.spec.at:119-137`）按 UTF-16 单元索引调用 `s.slice(i, i + 1)`，未对非 ASCII/孤立代理项做码点解码与 `\uXXXX` 转义（cf. `vendor/cosmokit/src/string.at:352-406`）。
2. **NB2**：`make_summary_key_set`（`index.at:450-460`）暴露 `size`、`has`、`values`（Array）、`_isProjectionKeySet` 与 `_keys`，未实现 `Symbol.iterator` / `forEach` / `keys` / `entries`。
3. **NB3**：未观察遗留拒绝检查（`index.at:849-853`、`1311-1336`）使用 `enqueue_microtask` 而非 Node `setImmediate` 宏任务（已在 `docs/plans/053-dsh-session-projection.md` 说明）。
4. **NB4**：`val_to_diag_str`（`index.at:289`）将数组/函数格式化为 `"[object Object]"`。
