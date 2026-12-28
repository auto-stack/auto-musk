# PLAN-159 交付报告 · `@deepseek-ai/dsh-command-feedback`

- **状态**：已完成并归档（2026-12-28）
- **实现提交**：`8eb35b3`（`plan-159-dev`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **交付范围**：`packages/feedback/command-feedback/`（2/2 源文件：`src/types.ts`、`src/index.ts`）

## 验证结果

| 检查项 | 结果 |
|---|---|
| `check-source 159` | PASS（`manifests=397 vendor=9 symbols=12`） |
| `compare 159` | PASS（`vitest=16/16 auto_cases=3 traces=6 bin_sha256=d6736c87ab2be13d`） |
| `python -B -m unittest tests.test_dsh_159_command_feedback -v` | `4/4 OK`（`1341.849s`，5/5 变异被 `"TS vs Auto divergence"` 击杀） |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 3`，见[复审](../reviews/159-dsh-command-feedback.md)） |

## 关键实现与修正

1. `REMOTE_METHOD_DESCRIPTOR` 按 Typert v1 契约补齐 `version: 1` 并对 `inv`、`entry`、`methods`、`desc` 执行 `.freeze()`，消除 `case_2` 中的 `trap:LangError`。
2. `dsh_command_feedback.spec.at` 的 `case_3` 将 `DSH_HOME` 与 VFS 路径对齐 `home-paths` 默认 Win32 语义（`C:/dsh-cf` 与 `C:/dsh-cf/.anonymous-user-id`），使匿名用户 ID 读取与上游逐字节一致。
3. 为 `PLAN-160`（`@deepseek-ai/dsh-message-feedback`）提供共享 `FEEDBACK_CATEGORIES` 分类枚举。
