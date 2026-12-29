# PLAN-170: `@deepseek-ai/dsh-tool-bash-persistent`

- **Status**: In progress
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-tool-bash-persistent` (`packages/shell/tool-bash-persistent`)
- **Worktree**: `D:/autostack/.wt/musk-170/auto-musk` (`plan-170-dev`)

## Scope
Port `packages/shell/tool-bash-persistent/src/index.ts` (blob `ac8d11ef771775cbb4217304312ebb6c961bc7d7`, 488L) 1:1 to pure Auto (`packages/shell/tool-bash-persistent/src/index.at`):
- Exports `name` (`"tool-bash-persistent"`), `inject` (`['tools', 'terminals', 'workingDirectory']`), `Config`, and `apply(ctx, config)` (strict validation + registers persistent `bash` tool via `defineTool`).
- Bash-specific quoting (`quoteForBash` `$'...'`), wrapping (`printf`/`eval`/`__dsh_persistent_bash_status`), `trimTrailingNewline` (strips all trailing `\r?\n`), `commandOutput` (`^(\d+)\r?\n`, no wrapper stripping), `renderCaptured` (`[Command finished with exit code N]` for all defined exit codes including `0`), timeout trailer `TIMEOUT_STATUS_MARKER = '[Command timed out or OOM]'`, and `stty -echo; set +H` init handshake throwing `TerminalError(..., 'INIT_REJECTED')` on `exited` or `timeout`.
- Pure-Auto scalar UTF-16-aware `truncate_no_split` (avoids `dsh_output_retention`'s `str_to_utf16`-backed helper on multi-byte UTF-8).

## Verification Plan
- `python -B tools/dsh/verify.py check-source 170` -> PASS
- `python -B tools/dsh/verify.py compare 170` -> PASS (upstream Vitest `tools.spec.ts` + `loader-composition.spec.ts`, 3 Auto/TS parity trace cases, 6 traces)
- `python -B -m unittest tests.test_dsh_170_tool_bash_persistent -v` -> 4/4 OK (5/5 mutations killed by `"TS vs Auto divergence"`)
- Independent read-only review (`VERDICT: PASS`, 0 blocking)
- Rebase onto `main` + `range-diff` + `wt-guard.ps1` + `--ff-only` merge + post-merge verify (`3/3 OK`)
