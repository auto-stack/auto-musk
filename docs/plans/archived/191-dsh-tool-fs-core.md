# PLAN-191: Port `@deepseek-ai/dsh-tool-fs` Slice 1/4 (7/21 files)

- **Status**: `archived` (`VERDICT: PASS`)
- **Package**: `@deepseek-ai/dsh-tool-fs` (Slice 1/4: 7/21 files; remaining 14 deferred to `PLAN-192`～`194`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Worktree**: `D:/autostack/.wt/musk-191/auto-musk` (`plan-191-dev`)
- **Depends On**: `PLAN-002`, `PLAN-027`, `PLAN-057`, `PLAN-058`, `PLAN-065`, `PLAN-066`, `PLAN-067`, `PLAN-069`

## Scope

`error.ts`, `image-error.ts`, `mutation-result.ts`, `session-cwd.ts`, `read-target.ts`, `diff.ts`, `sandbox.ts` (Auto modules under `src/` use underscore filenames; `.toml` maps retain upstream hyphenated paths).

## Acceptance & Verification

- `check-source 191`: `PASS` (`manifests=397 vendor=9 symbols=12`)
- `compare 191` on `a300e3e`: `PASS` (Windows Vitest `error.spec.ts` + `diff.spec.ts` `16/16`, `auto_cases=3`, `traces=7`, `bin_sha256=1cb6cc35dd9c79b7`)
- `tests.test_dsh_191_tool_fs_core` on `b599133` (`task-48633`): `4/4 OK` (`1570.836s`, 5/5 unique mutations killed by `"TS vs Auto divergence"`; `a300e3e` subsequently fixed `sandbox.at` + added step-3 probe coverage and re-verified `check-source` + `compare PASS`)
- Zero `.rs`, LF-only, zero forbidden tokens, zero `.pyc`.
- Independent read-only review Round-2 against `9c2670d3bce5275e0d1610272958121af87787bb` -> **`VERDICT: PASS`** ([review](../../reviews/191-dsh-tool-fs-core.md)).
