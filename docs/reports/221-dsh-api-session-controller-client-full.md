# PLAN-221 交付报告：`@deepseek-ai/dsh-api-session-controller` Client Manager, Service & Entrypoint

- **状态**: 已完成（待快进合回 `main`）
- **分组**: `### Desktop 直连关键路径（PLAN-201+）`
- **上游基线**: `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: 3/40 文件（**关闭 `client/` 19/19**，累计 **35/40**）：
  - `packages/api/session-controller/src/client/sessions/manager.ts` → `manager.at`
  - `packages/api/session-controller/src/client/sessions/service.ts` → `service.at`
  - `packages/api/session-controller/src/client/index.ts` → `index.at`
- **剩余 `scc_deferred_sources`**: 5 份 Host 文件（`agent.ts`, `commands.ts`, `list.ts`, `skill-catalog.ts`, `index.ts`，依赖 `@deepseek-ai/dsh-session-query` 与 `@deepseek-ai/dsh-util-time`）

## 验证结果

| 项目 | 结果 |
|:---|:---|
| `check-source 221` | `PASS plan=221 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=16` |
| `compare 221` | `PASS plan=221 vitest=173/173 auto_cases=4 traces=8 bin_sha256=2f72560871fb76eb` |
| Vitest 明细 | `client-apply` (7) + `inbox-projection` (7) + `manager` (95) + `reference-ownership` (17) + `sessions-service` (46) + `summary-types` (1) = **173/173** |
| TS 类型探针 | 严格模式（`exactOptionalPropertyTypes: true`）PASS；因 `client/transport.ts` 依赖缺失的生成声明 `@deepseek-ai/dsh-api-session-controller/remote`，按 `PLAN-219`/`220` 惯例在探针头部与 `index.toml` `[gaps]` 记录排除 |
| 全量 `unittest` | `Ran 4 tests in 4069.159s — OK`（`test_01`/`02`/`03`/`04` 全部 `ok`，**8/8** 变异被 `"TS vs Auto divergence"` 击杀） |
| 独立复审 | `VERDICT: PASS`（`blocking_findings: 0`，见 [复审报告](../reviews/221-dsh-api-session-controller-client-full.md)） |

## 8 项变异清单

1. `manager_effective_blank_skip_engaged` — KILLED
2. `manager_workspace_attach_skip` — KILLED
3. `manager_removed_always_delete` — KILLED
4. `manager_entry_cache_skip_reuse` — KILLED
5. `service_inc_decimal_skip_carry` — KILLED
6. `service_session_of_skip_identity_check` — KILLED
7. `service_release_skip_retire` — KILLED
8. `client_index_skip_connected_guard` — KILLED

## 提交与 Rebase SHA 映射

- `feat(dsh): port @deepseek-ai/dsh-api-session-controller client manager, service, and entry (PLAN-221, 3/40)`: `f90153b` → `22ba17c`（rebase 至 `main` `c0b9271`，`git range-diff da57f7b..6709fd4 main..HEAD` 逐条等价；`tools/dsh/verify.py` 与 `upstream/dsh.lock` 尾部重建保留 `PLAN-262`）
- `docs(plan-221): archive review, report, and roadmap`: `6709fd4` → `31e3157`（随后 amend 补录本映射）
