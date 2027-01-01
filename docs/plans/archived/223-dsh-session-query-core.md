# PLAN-223 · `@deepseek-ai/dsh-session-query` Batch 1（9/12 核心、工具与追踪文件）

- **Status**: completed（已合并归档）
- **Plan ID**: `PLAN-223`
- **Track**: Desktop 直连关键路径（`PLAN-201`–`PLAN-249`）
- **Worktree**: `D:/autostack/.wt/musk-223/auto-musk` (`plan-223-dev`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Depends On**: `048`, `052`, `222`
- **Package Manifest**: `packages/session-query/session-query/package.json` (`0d6256649b4eaa9ce0771e4ede82b00926ced0b0`)
- **Source Targets (9/12)**:
  - `src/cursor.ts` (`8ee2a6660d97db55946d11bb7166114931916790`) → `src/cursor.at`
  - `src/types.ts` (`cca5b2283ea0874d354ce9a5cc5149c993b54c5a`) → `src/types.at`
  - `src/config.ts` (`e5475e3df66a1257ff293ee9787b61be1f6001f7`) → `src/config.at`
  - `src/sources.ts` (`9c73d3d4743708c5e5cebfa04720c6594e952e4b`) → `src/sources.at`
  - `src/cold-read.ts` (`b8477cb0834eaa70d96aba1bb92b1a8e86f424be`) → `src/cold_read.at`
  - `src/extraction.ts` (`198b11819796c6dd73a1156267aa7fb5793e8533`) → `src/extraction.at`
  - `src/documents.ts` (`8788c8ea35270340a866003edcc229efd7140ee2`) → `src/documents.at`
  - `src/filters.ts` (`91ae640615860c07d28feeaa3841b5488afe6d53`) → `src/filters.at`
  - `src/tracing.ts` (`0cd3fccfbb8e5f740bd88014d36b52bf23a4740a`) → `src/tracing.at`
- **Deferred Sources (`scc_deferred_sources`, 3/12，交接 `PLAN-224`)**:
  - `packages/session-query/session-query/src/corpus.ts`
  - `packages/session-query/session-query/src/observation.ts`
  - `packages/session-query/session-query/src/index.ts`
- **Upstream Tests**:
  - `packages/session-query/session-query/tests/search-helpers.spec.ts` (`ccbc4430a71a17d6c7a44f69a84444bfa182f513`)
  - `packages/session-query/session-query/tests/tracing.spec.ts` (`4f97cdb72a1ddcf3cf3a3205952b8a179ec95061`)

## Acceptance Gates（全部达成）

1. Pure Auto（零 `.rs`、零 FFI、零 CRLF、零禁用 token、零 symlink/junction） — **PASS**
2. `check-source 223` — **PASS** (`manifests=397 vendor=9 symbols=46`)
3. `compare 223` — **PASS** (`vitest=29/29 auto_cases=4 traces=8 bin_sha256=fa1dbbdaf91de974`, 严格 TS 类型探针 `exactOptionalPropertyTypes: true` PASS)
4. 独立只读复审 — **`VERDICT: PASS`** (`blocking_findings: 0`, reviewer `6eaeb2dd-df42-407c-ab20-226312c3fb46`)
5. `tests/test_dsh_223_session_query_core.py` — **4/4 OK** (`2532.537s`, 8/8 变异严格被 `"TS vs Auto divergence"` 击杀)
6. `wt-guard.ps1` clean、`git rebase main`、`--ff-only` 合回、`main` 上重放 `3/3 OK`
