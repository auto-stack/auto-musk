---
plan: PLAN-029
plan_id: PLAN-029
plan_revision: 1
stage: review
task_id: T-06
commit: e0ad92513e87a492bf239b2a567fcca5e1d0eaca
reviewed_commit: e0ad92513e87a492bf239b2a567fcca5e1d0eaca
upstream_tag: dsh-v0.2.2-rc.5
upstream_commit: 9c2670d3bce5275e0d1610272958121af87787bb
outcome: pass
blocking_findings: 0
non_blocking_findings: 3
reviewer: Independent Reviewer
reviewed_at: 2026-12-17
---

# PLAN-029 独立复审报告 · Loader 配置组、隔离作用域、节点 Entry 与装配树

> **复审结论**：**`outcome: pass`**（第 2 轮复审提交 `e0ad92513e87a492bf239b2a567fcca5e1d0eaca`，`blocking_findings: 0`，`non_blocking_findings: 3`；第 1 轮复审提交 `9e907f8cb56e728096967db8693f58156d5aa388` 曾检出 1 项阻塞缺陷，已修复并重新通过全部独立复验）。

- **Plan**：[029-dsh-loader-config-tree.md](../plans/archived/029-dsh-loader-config-tree.md)
- **Worktree**：`D:/autostack/.wt/musk-029/auto-musk`（分支 `plan-029-dev`）
- **上游基线**：`D:/github/deepseek-harness` tag `dsh-v0.2.2-rc.5`（commit `9c2670d3bce5275e0d1610272958121af87787bb`：`vendor/loader/src/config/entry.ts` blob `b73c116d3fc0e18b0ea47284298e72e60c9b8c55`、`group.ts` blob `448f3a35886a3302c285a09e308d6d24638579b5`、`isolate.ts` blob `43747992cef8db4fac468b72eda12901b4d2f671`、`tree.ts` blob `5b5648f576d687c499cff124d744a79121cb9bd6`）

---

## 1. 两轮独立复审摘要

| 轮次 | 待审提交 | 结论 | 关键发现与处置 |
|---|---|---|---|
| 第 1 轮 | `9e907f8cb56e728096967db8693f58156d5aa388` | `fail` (`blocking_findings: 1`, `non_blocking_findings: 5`) | 独立 `$env:TEMP` 外部消费者 `cordis:slow` 复现阻塞缺陷：`Entry.init()`（[`config_runtime.at`](../../vendor/loader/src/config_runtime.at#L942-L952) / `e_init_settled`）将 `fiber.await_settled()` 串入返回值（导致 `CREATE_RESOLVED_WHILE_APPLY_PENDING=false`）且以 `e_init_noop_err` 吞掉 `_initTask` 拒绝 |
| 第 2 轮 | `e0ad92513e87a492bf239b2a567fcca5e1d0eaca` | `pass` (`blocking_findings: 0`, `non_blocking_findings: 3`) | 验证 `git diff 9e907f8..e0ad925`：`e_init_settled` 改为分离（detached）派发后返回 `undefined`，`entry_init_impl` 取消异常吞并并传播 `_initTask` 拒绝；双端探针 `Case 2 step 1` 补测 `cordis:slow` 与 `cordis:badPlugin`；同步修正 `entry_init_inner` 错误消息参数顺序与 `js_arr_insert` 负下标切片语义，移除 `config_tree.spec.at` 闲置局部变量 |

---

## 2. 纯 Auto、桶边界与卫生检查

1. **禁止项扫描**：`vendor/loader/` 与 `vendor/cordis/` 下 `rg -n 'use\.rs|extern "C"'` 返回 0 匹配。
2. **跨包桶边界**：[`vendor/cordis/src/index.at`](../../vendor/cordis/src/index.at) 未改动（与 `a1375a7` 零差异）；[`vendor/loader/src/config_runtime.at`](../../vendor/loader/src/config_runtime.at) 及 4 个 `pub use` 门面 [`config_entry.at`](../../vendor/loader/src/config_entry.at)、[`config_group.at`](../../vendor/loader/src/config_group.at)、[`config_isolate.at`](../../vendor/loader/src/config_isolate.at)、[`config_tree.at`](../../vendor/loader/src/config_tree.at) 全部跨包 `use` 均严格经 `cosmokit.index.*`、`schemastery.index.*`、`cordis.index.*`。
3. **`wt-guard`**：`pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/musk-029/auto-musk` 退出码 `0`（`clean — 下无任何 reparse point`）。

---

## 3. 遗留非阻塞项（`3`）

1. **`e_get_id` / `e_get_disabled` 静态字段与动态方法双轨**（[`config_runtime.at`](../../vendor/loader/src/config_runtime.at#L485-L486)）：`e_get_id` 与 `e_get_disabled` 未挂成 JS getter，`sync_entry_js_fields` 将 `ej.id`/`ej.disabled` 写入为快照字段；Auto 调用方通过 `Entry.id()` 与 `Entry.disabled()` 动态计算真实值。
2. **`iso_partial_dispose` 多键遍历**（[`config_runtime.at`](../../vendor/loader/src/config_runtime.at#L2595-L2635)）：上游 `isolate.ts` L146 在多键 `legacy.isolate` 命中仍在用领域时用 `return` 提前返回，Auto 改为逐键 `still_used = true; break`，避免后续孤立键漏收。
3. **无内部加载器报错文案参数**（[`config_runtime.at`](../../vendor/loader/src/config_runtime.at#L1717)）：`tree_import_compose_cb` 在纯 Auto 树导入非 `cordis:` 模块时调用 `new_error_with_stack("Cannot import module in pure Auto tree without internal loader: " + mod_name, "")`；该处行为等价且 `internal` 模块加载将在 `PLAN-030` 补齐。

---

## 4. 第 2 轮独立验证实测记录（基于 `e0ad925`）

| 检查项 | 退出码 | 实测输出摘要 |
|---|---|---|
| `python -B tools/dsh/verify.py check-source 029 --repo D:/github/deepseek-harness` | `0` | `check-source PASS plan=029 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=15` |
| `python -B tools/dsh/verify.py compare 029 --repo D:/github/deepseek-harness --out-dir $env:TEMP/rev-029-r2` | `0` | `compare PASS plan=029 vitest=skip(probe) auto_cases=4 traces=8 bin_sha256=9d93c15ca37f4050`；`trace_steps_compared=8`、`first_diff=null`、`engine="a2r"`、`legacy_dispatches=0`、`ALL_SPEC_PASS\|4`；含 `create_resolved_while_pending: true`、`tasks_while_pending: 1`、`tasks_after_await: 0`、`init_reject_propagated: true` |
| `python -B -m unittest -v tests/test_dsh_029_loader_config_tree.py` | `0` | `Ran 4 tests in 578.428s OK`（`check-source`、双端回执、4 项语义变异负控、`tsc`/Auto 跨包正反例） |
| 独立 `$env:TEMP/rev-029-r2-consumer` 外部 Auto 消费者 | `0` | `AUTO_EXIT=0` / `RUSTC_EXIT=0` / `RUN_EXIT=0`；输出 `CREATE_RESOLVED_WHILE_APPLY_PENDING=true TASKS_BEFORE=1 TASKS_AFTER=0 BAD_STATE=2 BAD_REJECTED=true`（`engine="a2r"`, `legacy_dispatches=0`）；临时目录已清理 |
