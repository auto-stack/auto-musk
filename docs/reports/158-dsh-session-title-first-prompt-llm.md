# PLAN-158 交付报告 · `@deepseek-ai/dsh-session-title-first-prompt-llm` 首条用户消息 LLM 标题提供方（**1/1 完整包，闭合 `session-title*` 3/3**）

- **交付日期**：2026-12-28
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-158-dev` @ `4cf217e`（基线 `c08bacd`；合入前 rebase 至最新 `main`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[158-dsh-session-title-first-prompt-llm.md](../reviews/158-dsh-session-title-first-prompt-llm.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 2`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/index.ts` | `1cd6aa26ea23be4b45142a8ef6de52a164a23dda` | `src/index.at` |

完成本包后，`session-title*` 家族全部 **3/3** 模块（`session-title`、`session-title-llm`、`session-title-first-prompt-llm`）闭合。

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 158` | PASS（`manifests=397 vendor=9 symbols=4`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 158` | PASS（`vitest=16/16 auto_cases=3 traces=6 bin_sha256=8c865080892ad54d`，含 `provider.spec.ts` 14/14 与 `loader-composition.spec.ts` 2/2） |
| 全量单测与 5 项变异 | `python -B -m unittest tests.test_dsh_158_session_title_first_prompt_llm -v` | `Ran 4 tests in 1636.138s OK`（`max_workers=1`，5/5 变异以 `"TS vs Auto divergence"` 击杀） |

## 执行期间修复

1. `packages/session/session-title-first-prompt-llm/src/index.at`：将保留字局部变量 `shared` 重命名为 `shared_fields`。
2. `packages/session/session-title-first-prompt-llm/src/index.at`：将 `stf_system_prompt` 中的跨行 `+` 拼接改为分段 `s = s + ...`。
