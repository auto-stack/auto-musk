# PLAN-223 交付报告：`@deepseek-ai/dsh-session-query` Batch 1（9/12）

- **状态**: 已完成（待快进合回 `main`）
- **分组**: `### Desktop 直连关键路径（PLAN-201+）`
- **上游基线**: `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: 9/12 文件（`cursor`, `types`, `config`, `sources`, `cold-read`, `extraction`, `documents`, `filters`, `tracing`）
- **剩余 `scc_deferred_sources`（3/12，交接 `PLAN-224`）**: `corpus.ts`, `observation.ts`, `index.ts`

## 验证结果

| 项目 | 结果 |
|:---|:---|
| `check-source 223` | `PASS plan=223 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=46` |
| `compare 223` | `PASS plan=223 vitest=29/29 auto_cases=4 traces=8 bin_sha256=fa1dbbdaf91de974` |
| Vitest 明细 | `search-helpers.spec.ts` + `tracing.spec.ts` = **29/29** |
| TS 类型探针 | 严格模式（`exactOptionalPropertyTypes: true`）PASS |
| 全量 `unittest` | `Ran 4 tests in 2532.537s — OK`（`test_01`/`02`/`03`/`04` 全部 `ok`，**8/8** 变异首轮全部被 `"TS vs Auto divergence"` 击杀） |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`，见 [复审报告](../reviews/223-dsh-session-query-core.md)） |

## 8 项变异清单

1. `config_drop_cause` — KILLED (`"TS vs Auto divergence"`)
2. `sources_skip_depth_default` — KILLED (`"TS vs Auto divergence"`)
3. `cold_read_swallow_close_on_ok` — KILLED (`"TS vs Auto divergence"`)
4. `extraction_skip_tool_error_code` — KILLED (`"TS vs Auto divergence"`)
5. `documents_shadowed_as_current` — KILLED (`"TS vs Auto divergence"`)
6. `filters_skip_range_order_check` — KILLED (`"TS vs Auto divergence"`)
7. `filters_disable_unicode_case_fold` — KILLED (`"TS vs Auto divergence"`)
8. `tracing_invert_child_id_sort` — KILLED (`"TS vs Auto divergence"`)

## 提交与 Rebase SHA 映射

- `feat(dsh): port @deepseek-ai/dsh-session-query core, helpers, and tracing (PLAN-223, 9/12)`: `e758a96`（基于 `main` `de3f399`，线性快进无冲突）
- `docs(plan-223): archive review, report, and roadmap`（本提交）
