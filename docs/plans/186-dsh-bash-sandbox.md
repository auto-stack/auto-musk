# PLAN-186: Port `@deepseek-ai/dsh-bash-sandbox` (2/2 complete package closure)

- **Status**: `in_progress`
- **Package**: `@deepseek-ai/dsh-bash-sandbox` (2/2 complete package closure)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Worktree**: `D:/autostack/.wt/musk-186/auto-musk` (`plan-186-dev`)
- **Depends On**: `PLAN-027`, `PLAN-065`, `PLAN-067`, `PLAN-083`, `PLAN-183`

## Scope

| Upstream Source | Blob | Target | Map |
| :--- | :--- | :--- | :--- |
| `packages/shell/bash-sandbox/src/helpers.ts` | `317faa429fac5019a2b5d789f8ad35bc1f3e339f` | `src/helpers.at` | `helpers.toml` |
| `packages/shell/bash-sandbox/src/index.ts` | `1cf112d309275b2c28a32eb349c7ad1dcb5d76b6` | `src/index.at` | `index.toml` |

## Acceptance & Verification

- `python -B tools/dsh/verify.py check-source 186 --repo D:/github/deepseek-harness` -> `PASS`
- `python -B tools/dsh/verify.py compare 186 --repo D:/github/deepseek-harness` -> `PASS` (`win32`: Vitest skipped per upstream `windowsUnsupportedPackages` in `vitest.config.ts` @ `9c2670d3`, same gating as `PLAN-082`/`PLAN-183`; off-`win32`: `57` across `sandbox.spec.ts`, `foreground-timeout.spec.ts`, `partial-landlock.spec.ts`; `auto_cases=3`, `traces=6`)
- `python -B -m unittest tests.test_dsh_186_bash_sandbox -v` -> `4/4 OK` (5/5 mutations killed by `"TS vs Auto divergence"`)
- Zero `.rs` files in `packages/shell/bash-sandbox/`, LF-only, zero forbidden tokens.
- Independent read-only review against `9c2670d3bce5275e0d1610272958121af87787bb` -> `VERDICT: PASS`.
