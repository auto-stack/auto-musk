# PLAN-155 交付报告 · `@deepseek-ai/dsh-tool-call-timeout-policy` 协作式工具调用超时守卫（**1/1 完整包**）

- **交付日期**：2026-12-28
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-155-dev` @ `d4a758a3e14bb983e805c2c512e021fabc707156`（基线 `b6c252c`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[155-dsh-tool-call-timeout-policy.md](../reviews/155-dsh-tool-call-timeout-policy.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 4`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/index.ts` | `9ee3c7026b52df87510f0af1d4c55b073d4168a2` | `src/index.at` |

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 155` | PASS（`manifests=397 vendor=9 symbols=4`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 155` | PASS（`vitest=12/12 auto_cases=3 traces=6 bin_sha256=fd93f3154154d2c9`） |
| 全量单测与 5 项变异 | `python -B -m unittest tests.test_dsh_155_tool_call_timeout_policy -v` | `Ran 4 tests in 1917.329s OK`（`max_workers=1`，5/5 变异以 `"TS vs Auto divergence"` 击杀） |

## 执行期间修复

1. `tools/dsh/verify.py`：`PLAN_SPECS["155"].auto_pac_deps` 补齐测试依赖 `schemastery`。
2. `packages/guard/timeout-policy/tests/dsh_tool_call_timeout_policy.spec.at`：删除无用函数 `next_abort_promise`；将保留字局部变量 `mod` 重命名为 `pmod`；将 `!gp(...).same_ref(...)` 提取为布尔局部变量 `same2` 规避一元 `!` 优先级问题。
