# PLAN-224 · `@deepseek-ai/dsh-session-query` Batch 2（3/12，整包闭合 12/12）

- **Status**: done
- **Plan ID**: `PLAN-224`
- **Track**: Desktop 直连关键路径（`PLAN-201`–`PLAN-249`）
- **Worktree**: `D:/autostack/.wt/musk-224/auto-musk` (`plan-224-dev`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Depends On**: `022`, `027`, `052`, `077`, `222`, `223`
- **Package Manifest**: `packages/session-query/session-query/package.json` (`0d6256649b4eaa9ce0771e4ede82b00926ced0b0`)
- **Source Targets (3/12，闭合 12/12)**:
  - `src/corpus.ts` (`7ab77166cf46d191aa133193d35a233accad9faa`, 323L) → `src/corpus.at`
  - `src/observation.ts` (`5254a40f0c2b29d8e1f895d6371530fbdf64fa9f`, 395L) → `src/observation.at`
  - `src/index.ts` (`dfb11fec65a338654c45feb520b862a6cc489592`, 420L) → `src/index.at`
- **Deferred Sources (`scc_deferred_sources`)**: `[]`（**整包闭合 12/12**）
- **Upstream Tests**:
  - `packages/session-query/session-query/tests/observation.spec.ts` (`19d345c9a875f53b87e1d9c17421911f8a8edbf1`)
  - `packages/session-query/session-query/tests/session-query.spec.ts` (`bca5ea3b9c80e22cde4c24841b2aea279f99ed5a`)

## Acceptance Gates

1. Pure Auto（零 `.rs`、零 FFI、零 CRLF、零禁用 token、零 symlink/junction）— PASS。
2. `check-source 224` PASS（`PASS plan=224 commit=9c2670d3bce5 manifests=397 vendor=9 symbols=9`）。
3. `compare 224` PASS（`vitest=74/74 auto_cases=4 traces=8 bin_sha256=d1a3ef41ef69cf78`，严格 TS 类型探针 `exactOptionalPropertyTypes: true`）。
4. 独立只读复审 `VERDICT: PASS`（`blocking_findings: 0`，见 [复审报告](../reviews/224-dsh-session-query-full.md)）。
5. `tests/test_dsh_224_session_query.py` `4/4 OK`（`Ran 4 tests in 1657.673s`，8/8 变异严格被 `"TS vs Auto divergence"` 击杀）。
6. `wt-guard.ps1` clean、`git rebase main`、`--ff-only` 合回、`main` 上重放 `3/3 OK` — rebase 完成（`fed07c4 → f262e2e`），待快进合回与重放。
