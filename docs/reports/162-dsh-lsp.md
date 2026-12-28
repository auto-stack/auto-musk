# PLAN-162 交付报告 · `@deepseek-ai/dsh-lsp`

- **状态**：已完成并归档（2026-12-28）
- **实现提交**：`dabe8e6`（`plan-162-dev`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **交付范围**：`packages/lsp/lsp/`（3/3 源文件：`src/brand.ts`、`src/types.ts`、`src/index.ts`）

## 验证结果

| 检查项 | 结果 |
|---|---|
| `check-source 162` | PASS（`manifests=397 vendor=9 symbols=16`） |
| `compare 162` | PASS（`vitest=19/19 auto_cases=3 traces=6 bin_sha256=70d8b0d2418da457`） |
| `python -B -m unittest tests.test_dsh_162_lsp -v` | `4/4 OK`（`1194.379s`，5/5 变异被 `"TS vs Auto divergence"` 击杀） |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 4`，见[复审](../reviews/162-dsh-lsp.md)） |

## 关键实现

1. `LspError` 基于 `dsh_llm.index.js_new_harness_error` 与 `js_harness_error_proto` 构建，保持 `name = "LspError"`、`code` 与 `cause` 语义。
2. `final_extension` 统一处理 `/` 与 `\` 分隔符，对无扩展名与点文件返回 `""`，并归一化为小写扩展名。
3. `Lsp.registerProvider` 按上游顺序完成全量校验与跨 provider 冲突检测，经 `ctx.effect` 原子预留 `id` 与全部扩展名；同步 disposer 一并释放。
4. 为后续 `lsp-stdio` 与 `tool-lsp` 解锁核心能力接缝。
