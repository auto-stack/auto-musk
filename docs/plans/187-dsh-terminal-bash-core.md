# PLAN-187: Port `@deepseek-ai/dsh-terminal-bash` Slice 1/2 (`config.ts` + `sanitize.ts`)

- **Status**: `in_progress`
- **Package**: `@deepseek-ai/dsh-terminal-bash` (Slice 1/2: 2/4 files; `session.ts` + `index.ts` deferred to `PLAN-188`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Worktree**: `D:/autostack/.wt/musk-187/auto-musk` (`plan-187-dev`)
- **Depends On**: `PLAN-022`, `PLAN-166`

## Scope

| Upstream Source | Blob | Target | Map |
| :--- | :--- | :--- | :--- |
| `packages/terminal/terminal-bash/src/config.ts` | `7cb37f1be7bb1c909c80c16ef4bcafcfd814e0e4` | `src/config.at` | `config.toml` |
| `packages/terminal/terminal-bash/src/sanitize.ts` | `1f28315fb11c67a03053b40ef0533f6839b3bc88` | `src/sanitize.at` | `sanitize.toml` |

Deferred to `PLAN-188`: `src/session.ts`, `src/index.ts`.

## Acceptance & Verification

- `python -B tools/dsh/verify.py check-source 187 --repo D:/github/deepseek-harness` -> `PASS`
- `python -B tools/dsh/verify.py compare 187 --repo D:/github/deepseek-harness` -> `PASS` (`win32`: Vitest skipped per upstream `windowsUnsupportedPackages` in `vitest.config.ts` @ `9c2670d3`; off-`win32`: `16` across `config.spec.ts` + `sanitize.spec.ts`; `auto_cases=3`, `traces=6`)
- `python -B -m unittest tests.test_dsh_187_terminal_bash_core -v` -> `4/4 OK` (5/5 mutations killed by `"TS vs Auto divergence"`)
- Zero `.rs` files in `packages/terminal/terminal-bash/`, LF-only, zero forbidden tokens.
- Independent read-only review against `9c2670d3bce5275e0d1610272958121af87787bb` -> `VERDICT: PASS`.
