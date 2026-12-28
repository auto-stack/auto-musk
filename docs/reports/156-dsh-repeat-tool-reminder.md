# PLAN-156 交付报告 · `@deepseek-ai/dsh-repeat-tool-reminder` 重复工具调用检测与提醒守卫（**1/1 完整包，闭合 `packages/guard/` 2/2**）

- **交付日期**：2026-12-28
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-156-dev` @ `cddfa7c`（基线 `6b79e0f`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[156-dsh-repeat-tool-reminder.md](../reviews/156-dsh-repeat-tool-reminder.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 6`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/index.ts` | `97a6766888f85541fb800d8b2476095398aaa6fa` | `src/index.at` |

完成本包后，`packages/guard/` 全部 **2/2** 模块（`timeout-policy`、`repeat-tool-reminder`）闭合。

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 156` | PASS（`manifests=397 vendor=9 symbols=3`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 156` | PASS（`vitest=20/20 auto_cases=3 traces=6 bin_sha256=495a75a1a15035ed`） |
| 全量单测与 5 项变异 | `python -B -m unittest tests.test_dsh_156_repeat_tool_reminder -v` | `Ran 4 tests in 1838.567s OK`（`max_workers=1`，5/5 变异以 `"TS vs Auto divergence"` 击杀） |

## 执行期间修复

1. `packages/guard/repeat-tool-reminder/tests/dsh_repeat_tool_reminder.spec.at`：`strip_msgs` 补充非数组保护（`arr.tag() != 5 && arr.tag() != 9` 时返回 `undefined`），确保 `skip_canonical_key_sort` 变异正常输出缺失的 `additionalContexts` 轨迹并由 `"TS vs Auto divergence"` 击杀，而非在 spec 内提前崩溃。
