# PLAN-143 交付报告 · `@deepseek-ai/dsh-compaction-basic` 核心模块（第 1/2 片，**3/5**）

- **交付日期**：2026-12-27
- **计划状态**：已完成并验收通过
- **分支与提交**：`plan-143-dev` @ `c1b64b1`
- **上游锚点**：`9c2670d3bce5275e0d1610272958121af87787bb`（`dsh-v0.2.2-rc.5`）
- **独立复审**：[143-dsh-compaction-basic-core.md](../reviews/143-dsh-compaction-basic-core.md) — `VERDICT: PASS`（`blocking_findings: 0`，`non_blocking_findings: 3`）

## 交付内容

| 上游文件 | Blob | Auto 目标 |
|---|---|---|
| `src/types.ts` | `23e195aab788d2e020f149f9e7df1b2ac70bea57` | `src/types.at` |
| `src/config.ts` | `3792d9694a5cc494407b03b3fb054a52d0a951d7` | `src/config.at` |
| `src/summarizer.ts` | `6220a53b255abda122be6aca711991c3a1654401` | `src/summarizer.at` |

> 推迟至 `PLAN-144`：`src/region.ts`、`src/index.ts`（完成后闭合 `packages/compaction/` **5/5**）。

## 验证证据

| 检查项 | 命令 | 结果 |
|---|---|---|
| 来源与导入校验 | `python -B tools/dsh/verify.py check-source 143` | PASS（`manifests=397 vendor=9 symbols=7`） |
| 双端轨迹与 Vitest | `python -B tools/dsh/verify.py compare 143` | PASS（`vitest=122/122 auto_cases=4 traces=8 bin_sha256=2be1f18ca4da3507`） |
| 完整单测 + 变异击杀 | `python -B -m unittest -v tests/test_dsh_143_compaction_basic_core.py` | `Ran 4 tests in 911.093s OK`（5/5 变异击杀） |

## 执行期间修复

1. `src/summarizer.at`：直接复用真实 `BlockAssembler`（通过 `asm.state` 在异步回调间传递），移除占位对象。
2. `dsh_compaction_basic_core.spec.at`：`is_obj_frozen` 改为调用真实 `v.is_frozen()`。
3. `tools/dsh/verify.py`：更新 `PLAN_SPECS["143"]` 的 `expected_vitest_count`/`expected_vitest_total_count` 为精确值 `122`。
4. 双端探针 `case_4`：修正 `BlockAssembler.push` 分片格式（`text-delta.text` 与 `block-end.block`）。
