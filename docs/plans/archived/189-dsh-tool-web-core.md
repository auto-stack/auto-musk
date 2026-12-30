# PLAN-189: Port `@deepseek-ai/dsh-tool-web` Slice 1/2 (`trust.ts` + `fetch.ts`)

- **Status**: `completed`
- **Package**: `@deepseek-ai/dsh-tool-web` (Slice 1/2: 2/4 files; `search.ts` + `index.ts` deferred to `PLAN-190`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Worktree**: `D:/autostack/.wt/musk-189/auto-musk` (`plan-189-dev`)
- **Depends On**: `PLAN-027`, `PLAN-036`, `PLAN-057`, `PLAN-058`, `PLAN-129`

## Scope

| Upstream Source | Blob | Target | Map |
| :--- | :--- | :--- | :--- |
| `packages/web/tool-web/src/trust.ts` | `d2e158fb62ec13639e103d1abe14b766daec0b4d` | `src/trust.at` | `trust.toml` |
| `packages/web/tool-web/src/fetch.ts` | `8eeab618ce25a1bf3c06fb4396d065eed7be017f` | `src/fetch.at` | `fetch.toml` |

Deferred to `PLAN-190`: `src/search.ts`, `src/index.ts`.

## Acceptance & Verification

- `python -B tools/dsh/verify.py check-source 189 --repo D:/github/deepseek-harness` -> `PASS`
- `python -B tools/dsh/verify.py compare 189 --repo D:/github/deepseek-harness` -> `PASS` (Windows Vitest enabled for `tool-web`, `auto_cases=3`, `traces=6`)
- `python -B -m unittest tests.test_dsh_189_tool_web_core -v` -> `4/4 OK` (5/5 mutations killed by `"TS vs Auto divergence"`)
- Zero `.rs` files in `packages/web/tool-web/`, LF-only, zero forbidden tokens.
- Independent read-only review against `9c2670d3bce5275e0d1610272958121af87787bb` -> `VERDICT: PASS` (commit `62cae81150503ff144125e0e8d3de51c1d2031da`).
