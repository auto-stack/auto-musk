# PLAN-225 交付报告：`@deepseek-ai/dsh-api-session-controller` Batch 6（`skill-catalog.ts` + `list.ts`，37/40）

- **状态**: 已完成（线性快进合回 `main`）
- **分组**: `### Desktop 直连关键路径（PLAN-201+）`
- **上游基线**: `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: `skill-catalog.ts` + `list.ts`（2/40，累计 **37/40**）
- **剩余 `scc_deferred_sources`（3/40）**: `agent.ts`, `commands.ts`, `index.ts`

## 验证结果

| 项目 | 结果 |
|:---|:---|
| `check-source 225` | `PASS plan=225 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=5` |
| `compare 225` | `PASS plan=225 vitest=74/74 auto_cases=4 traces=8 bin_sha256=34b4b3ab0cbab440` |
| Vitest 明细 | `session-skills.host.spec.ts` + `list-scheduling.host.spec.ts` + `summary-list.host.spec.ts` + `session-list-blank.host.spec.ts` + `session-search.host.spec.ts` = **74/74** |
| TS 类型探针 | 严格模式（`exactOptionalPropertyTypes: true`）PASS |
| 全量 `unittest` | `Ran 4 tests in 2579.880s — OK`（`test_01`/`02`/`03`/`04` 全部 `ok`，**8/8** 变异首轮全部被 `"TS vs Auto divergence"` 击杀） |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`，见 [复审报告](../reviews/225-dsh-api-session-controller-list-skills.md)） |

## 8 项变异清单

1. `skill_catalog_skip_user_invocable_filter` — KILLED (`"TS vs Auto divergence"`)
2. `skill_catalog_skip_not_found_map` — KILLED (`"TS vs Auto divergence"`)
3. `skill_catalog_skip_async_dispose` — KILLED (`"TS vs Auto divergence"`)
4. `list_metadata_always_new_object` — KILLED (`"TS vs Auto divergence"`)
5. `list_truncate_ignore_surrogate_pair` — KILLED (`"TS vs Auto divergence"`)
6. `list_invert_summary_sort_order` — KILLED (`"TS vs Auto divergence"`)
7. `list_search_skip_invalid_limit_halve` — KILLED (`"TS vs Auto divergence"`)
8. `list_search_skip_surface_current_check` — KILLED (`"TS vs Auto divergence"`)

## 提交与 Rebase SHA 映射

- `feat(dsh): port @deepseek-ai/dsh-api-session-controller skill-catalog and list (PLAN-225, 37/40)`: `59e493e`（基于 `main` `3992b52`，线性快进无冲突）
- `docs(plan-225): archive review, report, and roadmap`（本提交）
