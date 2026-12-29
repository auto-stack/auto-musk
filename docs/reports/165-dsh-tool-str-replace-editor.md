# PLAN-165 交付报告 · `@deepseek-ai/dsh-tool-str-replace-editor`

- **状态**：已完成并归档（2026-12-29）
- **实现提交**：`8d0b7d8`、`0d107ae`（`plan-165-dev`）
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **交付范围**：`packages/fs/tool-str-replace-editor/`（1/1 源文件：`src/index.ts`）

## 验证结果

| 检查项 | 结果 |
|---|---|
| `check-source 165` | PASS（`manifests=397 vendor=9 symbols=5`） |
| `compare 165`（终版 `0d107ae`） | PASS（`vitest=16/16 auto_cases=3 traces=6 bin_sha256=a2c8d5d5c6360bfe`） |
| `python -B -m unittest tests.test_dsh_165_tool_str_replace_editor -v` | `4/4 OK`（`2861.517s`，5/5 变异被 `"TS vs Auto divergence"` 击杀） |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 3`，见[复审](../reviews/165-dsh-tool-str-replace-editor.md)） |

## 关键实现

1. 完整实现 `view`（文件 `view_range` / `[start, -1]` / 6 列行号 / UTF-16 码元截断标记；目录 2 层递归跳过隐藏项与 `node_modules` / `__pycache__` 及码点排序）、`create`（`createIfAbsent` waterfall、`FS_ALREADY_EXISTS` / `FS_NOT_OBSERVED` 映射）、`str_replace`（`new_str: null` 拒收、唯一性/行号报错、`fs/edit-intent` 与 `replaceIfVersion`）、`insert`（`[0, lines.length]` 校验与 `tsre_format_val` 浮点格式化）及 `presentCall`。
2. `MutationPolicy` 严格校验 `ctx.sandboxPolicy` 存在性，并将 `FS_SANDBOX_DENIED` 包装为 `sandboxDenialMarker(mode)`。
3. 全部字符串索引均遵循 `a2x-rust` 契约（零 `str_to_utf16`、零字节/标量混用）。
