# PLAN-220 交付报告：`@deepseek-ai/dsh-api-session-controller` Client Session

- **状态**: 已完成（待快进合回 `main`）
- **分组**: `### Desktop 直连关键路径（PLAN-201+）`
- **上游基线**: `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: 1/40 文件（累计 **32/40**）：`packages/api/session-controller/src/client/sessions/session.ts`（blob `60194de5eb5bed57fb2d4ba10032678b77b4eaea`）→ `packages/api/session-controller/src/client/sessions/session.at`
- **剩余 `scc_deferred_sources`**: 8 份（`client/sessions/{manager,service}.ts`, `client/index.ts`, `agent.ts`, `commands.ts`, `list.ts`, `skill-catalog.ts`, `index.ts`）

## 验证结果

| 项目 | 结果 |
|:---|:---|
| `check-source 220` | `PASS plan=220 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=4` |
| `compare 220` | `PASS plan=220 vitest=114/114 auto_cases=4 traces=8 bin_sha256=4f936ab92cd974af` |
| Vitest 明细 | `session.client.spec.ts` (73) + `session-pending-submissions.client.spec.ts` (39) + `session-remote-rejection.client.spec.ts` (2) = **114/114** |
| TS 类型探针 | 严格模式（`exactOptionalPropertyTypes: true`）PASS；因 `../transport.ts` 依赖原始 RC 树缺失的生成声明 `@deepseek-ai/dsh-api-session-controller/remote`，按 `PLAN-219` 惯例在探针头部与 `session.toml` `[gaps]` 记录排除 |
| 变异测试（8 项） | **8/8 全部被 `"TS vs Auto divergence"` 击杀**：#1–#5、#7–#8 在 `task-8071` 击杀（`test_01`/`02`/`04` 全部 `ok`）；#6 改锚为活跃守卫 `session_load_older_skip_error_status` 后在 `task-8088` 单独击杀（`np=error` vs `np=idle`） |
| 独立复审 | Round 2 `VERDICT: PASS`（`blocking_findings: 0`，见 [复审报告](../reviews/220-dsh-api-session-controller-client-session.md)） |

## 8 项变异清单

1. `session_prompt_skip_first_prompt_reset` — KILLED（`task-8071`）
2. `session_subagent_allow_file` — KILLED（`task-8071`）
3. `session_accept_skip_blank_clear` — KILLED（`task-8071`）
4. `session_rename_skip_projection_apply` — KILLED（`task-8071`）
5. `session_cancel_op_wrong` — KILLED（`task-8071`）
6. `session_load_older_skip_error_status` — KILLED（`task-8088`，`np=error` vs `np=idle`）
7. `session_load_through_skip_reverse` — KILLED（`task-8071`）
8. `session_dispose_skip_retire_failed` — KILLED（`task-8071`）

## 提交与 Rebase SHA 映射

- `feat(dsh): port @deepseek-ai/dsh-api-session-controller client session (PLAN-220, 1/40)`: `f155b43` → `3f99f2d`（rebase 至 `main` `19b192e`，`git range-diff 5683ae8..ff06c56 main..HEAD` 逐条等价；`tools/dsh/verify.py` 与 `upstream/dsh.lock` 尾部重建保留 `PLAN-260`/`PLAN-261`）
- `docs(plan-220): archive review, report, and roadmap`: `ff06c56` → `d402ae0`（随后 amend 补录本映射）
