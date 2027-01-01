# PLAN-222 交付报告：`@deepseek-ai/dsh-session-format-catalog/message-projections`

- **状态**: 已完成（待快进合回 `main`）
- **分组**: `### Desktop 直连关键路径（PLAN-201+）`
- **上游基线**: `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: 1/6 文件（解除 `@deepseek-ai/dsh-session-query` 唯一未移植运行时依赖）
  - `packages/session/session-format-catalog/src/message-projections.ts` → `packages/session/session-format-catalog/src/message_projections.at`
- **剩余 `scc_deferred_sources`（5/6）**: `children.ts`, `current.ts`, `generated.ts`, `historical.ts`, `index.ts`（依赖尚未移植的 `dsh-session-format-v0-to-v1`..`v3-to-v4`）

## 验证结果

| 项目 | 结果 |
|:---|:---|
| `check-source 222` | `PASS plan=222 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=1` |
| `compare 222`（初轮） | `PASS plan=222 vitest=23/23 auto_cases=3 traces=3 bin_sha256=fe8cb0daf7c8cdba` |
| Vitest 明细 | `packages/session/session-format-catalog/tests/catalog.spec.ts` = **23/23**（`it.each` 展开） |
| TS 类型探针 | 严格模式（`exactOptionalPropertyTypes: true`）PASS，直接验证 `@deepseek-ai/dsh-session-format-catalog/message-projections` 导出类型可赋给 `readonly SessionMessageProjection[]` |
| 全量 `unittest` | `Ran 4 tests in 1781.735s — OK`（`test_01`/`02`/`03`/`04` 全部 `ok`，**4/4** 变异严格被 `"TS vs Auto divergence"` 击杀） |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`，见 [复审报告](../reviews/222-dsh-session-format-catalog-message-projections.md)） |

## 4 项变异清单

1. `skip_singleton_cache` — KILLED (`"TS vs Auto divergence"`)
2. `skip_push_projection` — KILLED (`"TS vs Auto divergence"`)
3. `push_null_projection` — KILLED (`"TS vs Auto divergence"`)
4. `freeze_catalog_array` — KILLED (`"TS vs Auto divergence"`)

## 提交记录

- `feat(dsh): port @deepseek-ai/dsh-session-format-catalog/message-projections (PLAN-222, 1/6)`: `6fc220e`（基于 `main` `1616c00`，线性快进无冲突）
- `docs(plan-222): archive review, report, and roadmap`（本提交）
