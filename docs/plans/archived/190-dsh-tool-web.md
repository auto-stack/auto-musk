# PLAN-190: Port `@deepseek-ai/dsh-tool-web` Slice 2/2 (`search.ts` + `index.ts`)

- **Status**: `completed`
- **Package**: `@deepseek-ai/dsh-tool-web` (Slice 2/2: **4/4 complete package closure**)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Worktree**: `D:/autostack/.wt/musk-190/auto-musk` (`plan-190-dev`)
- **Depends On**: `PLAN-022`, `PLAN-027`, `PLAN-057`, `PLAN-058`, `PLAN-086`, `PLAN-129`, `PLAN-189`

## Scope

| Upstream Source | Blob | Target | Map |
| :--- | :--- | :--- | :--- |
| `packages/web/tool-web/src/search.ts` | `f0bf05242112ef60846c5797ae928670537db7dc` | `src/search.at` | `search.toml` |
| `packages/web/tool-web/src/index.ts` | `4dbb22937dcdac9fbb274f3d8bc45f2348478812` | `src/index.at` | `index.toml` |

Complete package closure: 4/4 source files (`trust.ts`, `fetch.ts`, `search.ts`, `index.ts`), `scc_deferred_sources = []`.

## Acceptance & Verification

- `python -B tools/dsh/verify.py check-source 190 --repo D:/github/deepseek-harness` -> `PASS`
- `python -B tools/dsh/verify.py compare 190 --repo D:/github/deepseek-harness` -> `PASS` (Windows Vitest across `tool-web.spec.ts`, `spill.spec.ts`, `integration.spec.ts`, `load-path.spec.ts`; `auto_cases=3`, `traces=6`)
- `python -B -m unittest tests.test_dsh_190_tool_web -v` -> `4/4 OK` (5/5 mutations killed by `"TS vs Auto divergence"`)
- Zero `.rs` files in `packages/web/tool-web/`, LF-only, zero forbidden tokens.
- Independent read-only review against `9c2670d3bce5275e0d1610272958121af87787bb` -> `VERDICT: PASS` (commit `bb3335855171e56e8e12969337e97182214f377b`).
