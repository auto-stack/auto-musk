# PLAN-168: `@deepseek-ai/dsh-pwsh-sandbox`

- **Status**: In progress
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-pwsh-sandbox` (`packages/shell/pwsh-sandbox`)
- **Worktree**: `D:/autostack/.wt/musk-168/auto-musk` (`plan-168-dev`)

## Scope
Port both upstream source files 1:1 to pure Auto (zero `.rs`, zero native bindings, LF only):
1. `packages/shell/pwsh-sandbox/src/helpers.ts` (blob `963d769390e46d3fa6315ab5ee79c6b626ea9a5f`) -> `packages/shell/pwsh-sandbox/src/helpers.at`
   - Delegates `is_runner_spawn_failure`, `classify_runner_failure`, and `matches_signature` directly to `dsh_sandbox.index`, adds `classify_denial`, and re-exports the `dsh_sandbox.index` VFS test hooks (`sandbox_fs_*`) for deterministic `isUsableWorkdir` testing.
2. `packages/shell/pwsh-sandbox/src/index.ts` (blob `c1cbb7626f5c43cec250693d1fc8224eead323d3`) -> `packages/shell/pwsh-sandbox/src/index.at`
   - `SandboxPwshExecutor` extending `PwshLocalExecutor` with `static inject = ['subprocess', 'sandbox', 'sandboxPolicy']`, inherited `Config`, `sandboxMode` getter, `resolve`, `execute` (danger-full-access bypass + confined `executeArgv` prepare/onStarted + in-place memoized `decorateResult`), `onProcessDone` (per-process facts map by handle identity), and `confine`.

## Verification Plan
- `python -B tools/dsh/verify.py check-source 168` -> PASS
- `python -B tools/dsh/verify.py compare 168` -> PASS (upstream Vitest suites `foreground-timeout.spec.ts` + `sandbox.spec.ts`, 3 Auto/TS parity trace cases, 6 traces)
- `python -B -m unittest tests.test_dsh_168_pwsh_sandbox -v` -> 4/4 OK (5/5 mutations killed by `"TS vs Auto divergence"`)
- Independent read-only review (`VERDICT: PASS`, 0 blocking)
- Rebase onto `main` + `range-diff` + `wt-guard.ps1` + `--ff-only` merge + post-merge verify (`3/3 OK`)
