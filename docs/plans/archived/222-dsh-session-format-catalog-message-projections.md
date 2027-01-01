# PLAN-222 · `@deepseek-ai/dsh-session-format-catalog/message-projections`（1/6 文件）

- **Status**: completed（已合并归档）
- **Plan ID**: `PLAN-222`
- **Track**: Desktop 直连关键路径（`PLAN-201`–`PLAN-249`）
- **Worktree**: `D:/autostack/.wt/musk-222/auto-musk` (`plan-222-dev`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Depends On**: `085` (`@deepseek-ai/dsh-compaction-image-offload`)
- **Package Manifest**: `packages/session/session-format-catalog/package.json` (`76f3075e506fe3d6cecc7d21e175f750c068060a`)
- **Source Target (1/6)**:
  - `packages/session/session-format-catalog/src/message-projections.ts` (`d011783c12ef31fe23d405c67e1ec30ebd0b039e`, 7L) → `packages/session/session-format-catalog/src/message_projections.at`
- **Deferred Sources (`scc_deferred_sources`, 5/6)**:
  - `packages/session/session-format-catalog/src/children.ts`
  - `packages/session/session-format-catalog/src/current.ts`
  - `packages/session/session-format-catalog/src/generated.ts`
  - `packages/session/session-format-catalog/src/historical.ts`
  - `packages/session/session-format-catalog/src/index.ts`
  - （上述 5 个文件依赖尚未移植的 `dsh-session-format-v0-to-v1`..`v3-to-v4` 迁移包；本片仅闭合 `@deepseek-ai/dsh-session-query` 所需的 `/message-projections` 子路径。）
- **Upstream Test Calibration**: `packages/session/session-format-catalog/tests/catalog.spec.ts` (`209f4aee7bceb389a27376cfe9cb52fdefbdb052`, Vitest `23/23` due to `it.each` expansion)
- **Topological Role**: 解除 `@deepseek-ai/dsh-session-query`（`PLAN-223`+）的唯一未移植运行时依赖，进而解锁 `dsh-api-session-controller` 余下 5 个 Host 文件。

## Acceptance Gates（全部达成）

1. Pure Auto（零 `.rs`、零 FFI、零 CRLF、零禁用 token、零 symlink/junction） — **PASS**
2. `check-source 222` — **PASS** (`manifests=397 vendor=9 symbols=1`)
3. `compare 222` — **PASS** (`vitest=23/23 auto_cases=3 traces=3`, 严格 TS 类型探针 `exactOptionalPropertyTypes: true` PASS)
4. `tests/test_dsh_222_session_format_catalog_message_projections.py` — **4/4 OK** (`1781.735s`, 4/4 变异严格被 `"TS vs Auto divergence"` 击杀)
5. 独立只读复审 — **`VERDICT: PASS`** (`blocking_findings: 0`, reviewer `56734d8c-039a-4af7-90f6-b98affced888`)
6. `wt-guard.ps1` clean、`git rebase main`、`--ff-only` 合回、`main` 上重放 `3/3 OK`
