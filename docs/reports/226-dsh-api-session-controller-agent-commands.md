# PLAN-226 交付报告：`@deepseek-ai/dsh-api-session-controller` Batch 7（`agent.ts` + `commands.ts`，39/40）

- **状态**: 已完成（已 `git rebase main`，待快进合回 `main`）
- **分组**: `### Desktop 直连关键路径（PLAN-201+）`
- **上游基线**: `D:/github/deepseek-harness @ 9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **交付范围**: `agent.ts` + `commands.ts`（2/40，累计 **39/40**）
- **剩余 `scc_deferred_sources`（1/40）**: `packages/api/session-controller/src/index.ts`

## 验证结果

| 项目 | 结果 |
|:---|:---|
| `check-source 226` | `PASS plan=226 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=9` |
| `compare 226` | `PASS plan=226 vitest=112/112 auto_cases=4 traces=8 bin_sha256=2ed23e992467afb7` |
| Vitest 明细 | `session-cold`, `session-fork`, `session-models`, `session-presets`, `session-rename`, `subagent-access` (`.host.spec.ts`) = **112/112** |
| TS 类型探针 | 严格模式（`exactOptionalPropertyTypes: true`，补齐 `dsh-subagent` 声明与 `typert-registry` `.d.ts` ref）PASS |
| 全量 `unittest` | `Ran 4 tests in 5216.453s — OK`（`test_01`/`02`/`03`/`04` 全部 `ok`，**8/8** 变异首轮全部被 `"TS vs Auto divergence"` 击杀） |
| 独立复审 | 复审 `VERDICT: PASS`（`blocking_findings: 0`，见 [复审报告](../reviews/226-dsh-api-session-controller-agent-commands.md)） |

## 8 项变异清单

1. `agent_subagent_owner_always_false` — KILLED (`"TS vs Auto divergence"`)
2. `agent_skip_resume_dedup` — KILLED (`"TS vs Auto divergence"`)
3. `agent_skip_cwd_conflict_check` — KILLED (`"TS vs Auto divergence"`)
4. `agent_skip_image_serialization` — KILLED (`"TS vs Auto divergence"`)
5. `commands_has_prompt_content_accept_ws` — KILLED (`"TS vs Auto divergence"`)
6. `commands_create_allow_both_ws_and_cwd` — KILLED (`"TS vs Auto divergence"`)
7. `commands_fork_skip_negative_at_seq` — KILLED (`"TS vs Auto divergence"`)
8. `commands_update_queue_allow_non_text_edit` — KILLED (`"TS vs Auto divergence"`)

## 提交与 Rebase SHA 映射

- `feat(dsh): port @deepseek-ai/dsh-api-session-controller agent and commands (PLAN-226, 39/40)`: `646b1c4` → `fec713e`（基于 `main` `cee82ea` / `PLAN-266`；`upstream/dsh.lock` 与 `tools/dsh/verify.py` 相邻追加冲突已解，`git range-diff` 验证补丁等价）
- `docs(plan-226): archive review, report, and roadmap`: `0fcd3fc` → `f07b0e1`（本提交 amend 写入映射）
