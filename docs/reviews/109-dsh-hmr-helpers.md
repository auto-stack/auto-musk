# PLAN-109 独立复审 · `@deepseek-ai/dsh-hmr` 辅助模块（第 1/2 片，4/5）

## R1 复审（FAIL -> 已修复）

- **被审提交**: `d451e8a`（base `ba59d4c`）
- **复审子代理**: `6994e8b2-1fec-418a-b6dd-45d0373a4b97`
- **结论**: `VERDICT: FAIL`（`blocking_findings: 2`, `non_blocking_findings: 7`）
- **阻塞问题**:
  1. `packages/boot/hmr/src/watch_config.at:373-375`：在 `refresh()` 返回 rejected Promise 时读取了 Cordis Promise 上不存在的 `"reason"` 属性，而非调用 `promise_reason(r)`，导致实际错误被吞掉。
  2. `packages/boot/hmr/src/module_files.at`：缺少公开方法 `ModuleFiles.refresh(urls)`（上游 `module-files.ts:116-118`，被 `PLAN-110` 的 `index.ts:747` 直接调用）。
- **修复提交**: `4eb1b55`（`4 files changed, +75/-8`）—— 导入并使用 `cordis.index.promise_reason`、补齐 `ModuleFiles.refresh(urls)`、顺带将 `on_change` 的 `orig` 归一化并定义 `TAG_INT = 3`，在双端探针补齐 `after_refresh_stale: false` 与 `rejected_refresh_logged: true` 真实断言。

## R2 复审（PASS）

- **被审提交**: `4eb1b55`（diff `d451e8a..4eb1b55`）
- **复审子代理**: `f72d858c-dc28-44e0-9997-68a0be9948e6`
- **结论**: `VERDICT: PASS`（`blocking_findings: 0`, `non_blocking_findings: 1`）
- **核查要点**:
  1. 工作树干净；全部 15 个文件 LF-only、零 `.rs`、零 `use.rs`、零 `extern "C"`、零 `prop_own_value`、跨包仅经 `.index` 桶导入。
  2. R1 两项阻塞缺陷均已彻底闭合；`auto-traces.jsonl` 与 `ts-traces.jsonl` 逐字节一致，包含 `after_refresh_stale: false` 与 `rejected_refresh_logged: true`。
  3. 9 处磁盘文件 SHA-256 与 `auto-musk-dsh-109-n1r_1ywb\source-check.json`、`auto-musk-dsh-109-xro1g209\compare-receipt.json` 完全一致；全部 8 个步骤 exit `0`、`vitest=68/69`（`pending=1`）、`first_diff=null`、`a2r`、`legacy_dispatches=0`；`task-34282` 完整突变与契约套件 `7/7 OK`（`1430.245s`）。
- **非阻塞问题（R2）**:
  1. `packages/boot/hmr/src/watch_config.at:384-392`：包装非对象 rejection reason 时仅转换 `TAG_STR` / `TAG_INT` 且未附加 `{ cause: reason }`，上游使用 `new Error(String(reason), { cause: reason })`。
