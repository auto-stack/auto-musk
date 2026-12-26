# PLAN-130 交付报告 · `@deepseek-ai/dsh-compaction-tool-result-pruner`（**3/3 完整包**）

- **交付日期**：2026-12-26
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-130-dev` @ `1c9674e`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[130-dsh-compaction-tool-result-pruner.md](../reviews/130-dsh-compaction-tool-result-pruner.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 4`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/types.ts` | `8cc6934b105e5f804e218ac03f47e211e8701f0c` | `src/types.at` |
| `src/config.ts` | `3a2a376ea3a15ffadb9fd9aa542a2e2380a09fcb` | `src/config.at` |
| `src/index.ts` | `5f536bfc9b9848d2de0c807c9c8d255cd45914b8` | `src/index.at` |

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 130` | PASS（`manifests=397 vendor=9 symbols=6`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 130` | PASS（`vitest=12/12 auto_cases=4 traces=8 bin_sha256=e66e446a8b0686ae`） |
| 单测（`test_01`/`02`/`04`） | `python -B -m unittest -v tests/test_dsh_130_compaction_tool_result_pruner.py` | PASS（首轮 `test_01`/`02`/`04` 全绿） |
| 变异击杀（`test_03` 5/5） | `python -B -m unittest -v ...test_03_mutations_killed` | `Ran 1 test in 882.464s OK`（5/5 `"TS vs Auto divergence"`） |

## 执行期间修复

1. `src/index.at`：`ev_data.share()` 保留用于读取 `call_id`；`points.clone()` 替换为 `join_code_point_head_tail(points, head_end, marker, tail_start)` 避免 `List<int>` 克隆限制。
2. `src/config.at`：`f64` 安全整数边界字面量补 `d` 后缀（`9007199254740991.0d`）。
3. `tests/dsh_compaction_tool_result_pruner.spec.at` 与 TS 探针：`zeroPruner` 使用独立 `Context`；`JsVal.of_f64(1.5)` → `JsVal.of_float(1.5d)`；绑定 `ok_v` 消除 `!gp(...).as_bool()` 优先级问题。
4. `tests/test_dsh_130_compaction_tool_result_pruner.py`：`marker_omitted_on_prune` 改为替换 `marker = PRUNE_MARKER` → `marker = ""`，使其在不提前触发 `marker_inserted` 断言的前提下产生可验证的 `"TS vs Auto divergence"`。
