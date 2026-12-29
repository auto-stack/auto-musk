# PLAN-169: `@deepseek-ai/dsh-tool-pwsh-persistent`

- **Status**: In progress
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-tool-pwsh-persistent` (`packages/shell/tool-pwsh-persistent`)
- **Worktree**: `D:/autostack/.wt/musk-169/auto-musk` (`plan-169-dev`)

## Scope
Port `packages/shell/tool-pwsh-persistent/src/index.ts` (blob `69c2ef9990d35fd78c336404e03600d0c70a3753`, 500L) 1:1 to pure Auto (`packages/shell/tool-pwsh-persistent/src/index.at`):
- Exports `name` (`"tool-pwsh-persistent"`), `inject` (`['tools', 'terminals', 'workingDirectory']`), `Config` (schema with `backendType`, `timeoutMs`, `maxOutputChars`, `description`), and `apply(ctx, config)` (strict validation + registers persistent `pwsh` tool via `defineTool`).
- `quoteForPwsh` / `wrapCommand` single-line PowerShell wrapper using `util_crypto.index.random_uuid()`.
- Pure-Auto scalar UTF-16-aware `truncate_no_split` (avoids `dsh_output_retention`'s `str_to_utf16`-backed helper on multi-byte UTF-8).
- `commandOutput` (`^(\d+) *\r?\n`, wrapper stripping, single leading/trailing newline trim), `partialOutput`, `retainedScrollback` backwards pagination, `renderCaptured` (`[exit code: N]` only when non-zero), `renderShellExitStatus`, `respondToSessionExit`.
- `persistentShells` keyed by owner `container_id()` with `ctx.effect` + `owner.ctx.effect` cleanup, init rollback, per-owner `serialized` queue, and unconditional `deadline` disposal (`sym_dispose`) on every exit path.

## Verification Plan
- `python -B tools/dsh/verify.py check-source 169` -> PASS
- `python -B tools/dsh/verify.py compare 169` -> PASS (upstream Vitest `tools.spec.ts` + `readiness-timeline.spec.ts` + `loader-composition.spec.ts`, 3 Auto/TS parity trace cases, 6 traces)
- `python -B -m unittest tests.test_dsh_169_tool_pwsh_persistent -v` -> 4/4 OK (5/5 mutations killed by `"TS vs Auto divergence"`)
- Independent read-only review (`VERDICT: PASS`, 0 blocking)
- Rebase onto `main` + `range-diff` + `wt-guard.ps1` + `--ff-only` merge + post-merge verify (`3/3 OK`)
