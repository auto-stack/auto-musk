# PLAN-139 交付报告 · `@deepseek-ai/dsh-tool-ask-user`（**2/2 完整包**，闭合 `packages/interaction/` **5/5**）

- **交付日期**：2026-12-27
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-139-dev` @ `a721b04`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[139-dsh-tool-ask-user.md](../reviews/139-dsh-tool-ask-user.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 3`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/index.ts` | `ec810319d225734a5fee3cb72f4aa25701bf581a` | `src/index.at` |
| `src/timed.ts` | `9f3260ddcd08188675f98245c20e06bedf24744e` | `src/timed.at` |

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 139` | PASS（`manifests=397 vendor=9 symbols=6`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 139` | PASS（`vitest=24/24 auto_cases=4 traces=8 bin_sha256=41e7c9168ecbf578`） |
| 完整单测 + 变异击杀 | `python -B -m unittest -v tests/test_dsh_139_tool_ask_user.py` | `Ran 4 tests in 1219.005s OK`（5/5 变异击杀） |

## 执行期间修复

1. `upstream/dsh.lock` 与 `timed.toml`：修正 peer `timed.ts` 的 `expected_type_imports`（移除已内联于静态导入的 `@deepseek-ai/dsh-tools`）并补齐 `test_path`/`test_blob`/`probe_path`。
2. 双端探针：修正为读取 JSON Schema `parameters.properties.timeout` 并增加 `to_desc` 的 `!is_nullable` 保护。
3. `tools/dsh/verify.py`：上游 `it.each` 展开后 Vitest 实际为 `24/24`，更新 `expected_vitest_count=24` / `expected_vitest_total_count=24`。
4. `src/timed.at:100` 与 `src/index.at:56`：补齐 `seen.push(qid.move)` 与 `timeouts.push(pos_int.raw.share())`。
