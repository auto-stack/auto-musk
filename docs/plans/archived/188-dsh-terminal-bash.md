# PLAN-188: Port `@deepseek-ai/dsh-terminal-bash` Slice 2/2 (`session.ts` + `index.ts`)

- **Status**: `completed`
- **Package**: `@deepseek-ai/dsh-terminal-bash` (Slice 2/2: **4/4 complete package closure**)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Worktree**: `D:/autostack/.wt/musk-188/auto-musk` (`plan-188-dev`)
- **Depends On**: `PLAN-022`, `PLAN-050`, `PLAN-055`, `PLAN-065`, `PLAN-067`, `PLAN-069`, `PLAN-082`, `PLAN-092`, `PLAN-104`, `PLAN-166`, `PLAN-187`

## Scope

| Upstream Source | Blob | Target | Map |
| :--- | :--- | :--- | :--- |
| `packages/terminal/terminal-bash/src/session.ts` | `a78c6e4f7cfcdb7c733d92ce39f9fc8aaf4ccc21` | `src/session.at` | `session.toml` |
| `packages/terminal/terminal-bash/src/index.ts` | `bdb60aa1772e81955f2be53a711d6ecaee503782` | `src/index.at` | `index.toml` |

Complete package closure: 4/4 source files (`config.ts`, `sanitize.ts`, `session.ts`, `index.ts`), `scc_deferred_sources = []`.

## Acceptance & Verification

- `python -B tools/dsh/verify.py check-source 188 --repo D:/github/deepseek-harness` -> `PASS`
- `python -B tools/dsh/verify.py compare 188 --repo D:/github/deepseek-harness` -> `PASS` (`win32`: Vitest skipped per upstream `windowsUnsupportedPackages` in `vitest.config.ts` @ `9c2670d3`; off-`win32`: `105` across `index.spec.ts` + `local.spec.ts` + `session-buffer.spec.ts` + `session.spec.ts`; `auto_cases=3`, `traces=6`)
- `python -B -m unittest tests.test_dsh_188_terminal_bash -v` -> `4/4 OK` (5/5 mutations killed by `"TS vs Auto divergence"`)
- Zero `.rs` files in `packages/terminal/terminal-bash/`, LF-only, zero forbidden tokens.
- Independent read-only review against `9c2670d3bce5275e0d1610272958121af87787bb` -> `VERDICT: PASS` (Round 2 at `d534f933b8ce9df885437deeb9acf6122e31bdb5`).
