# PLAN-225 · `@deepseek-ai/dsh-api-session-controller` Batch 6（`skill-catalog.ts` + `list.ts`，2/40，累计 37/40）

- **Status**: done
- **Plan ID**: `PLAN-225`
- **Track**: Desktop 直连关键路径（`PLAN-201`–`PLAN-249`）
- **Worktree**: `D:/autostack/.wt/musk-225/auto-musk` (`plan-225-dev`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Depends On**: `001`, `002`, `010`, `022`, `027`, `034`, `036`, `043`, `044`, `047`, `048`, `050`, `051`, `052`, `053`, `065`, `066`, `069`, `073`, `077`, `078`, `080`, `081`, `091`, `102`, `103`, `201`, `202`, `203`, `204`, `208`, `217`, `218`, `219`, `220`, `221`, `222`, `223`, `224`
- **Package Manifest**: `packages/api/session-controller/package.json` (`66a868209fb7e4ea973fc9852d7bfe4df80837c0`)
- **Source Targets (2/40，累计 37/40)**:
  - `packages/api/session-controller/src/skill-catalog.ts` (`c9865b0e6bdbd44ed9b059c05dc85e5417d7f0f9`, 108L) → `packages/api/session-controller/src/skill_catalog.at`
  - `packages/api/session-controller/src/list.ts` (`830ebe21a9f8371648f137a9ba621ab58b73dd50`, 382L) → `packages/api/session-controller/src/list.at`
- **Deferred Sources (`scc_deferred_sources`, 3/40)**:
  - `packages/api/session-controller/src/agent.ts`
  - `packages/api/session-controller/src/commands.ts`
  - `packages/api/session-controller/src/index.ts`
- **Upstream Tests**:
  - `packages/api/session-controller/tests/session-skills.host.spec.ts` (`5181f37c7b7abc7672a771b5e232da38ae95da6d`)
  - `packages/api/session-controller/tests/list-scheduling.host.spec.ts` (`0cba6939d79853b9ed4bc6229482b4de2e248a9b`)
  - `packages/api/session-controller/tests/summary-list.host.spec.ts` (`19237931d4ab98e5b6277d745e699362215f422c`)
  - `packages/api/session-controller/tests/session-list-blank.host.spec.ts` (`e91fd6689e3bb89cf591f4c30dcd09e71b7ed115`)
  - `packages/api/session-controller/tests/session-search.host.spec.ts` (`9b14011fbefad9e4649236022d821dfa44c5aec7`)

## Acceptance Gates

1. Pure Auto（零 `.rs`、零 FFI、零 CRLF、零禁用 token、零 symlink/junction）— PASS。
2. `check-source 225` PASS（`PASS plan=225 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=5`）。
3. `compare 225` PASS（`vitest=74/74 auto_cases=4 traces=8 bin_sha256=34b4b3ab0cbab440`，严格 TS 类型探针 `exactOptionalPropertyTypes: true`）。
4. 独立只读复审 `VERDICT: PASS`（`blocking_findings: 0`，见 [复审报告](../reviews/225-dsh-api-session-controller-list-skills.md)）。
5. `tests/test_dsh_225_session_controller_list_skills.py` `4/4 OK`（`Ran 4 tests in 2579.880s`，8/8 变异严格被 `"TS vs Auto divergence"` 击杀）。
6. `wt-guard.ps1` clean、`git rebase main`、`--ff-only` 合回、`main` 上重放 `3/3 OK` — 已快进（基于 `3992b52`），待 `main` 重放。
