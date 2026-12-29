# PLAN-170: `@deepseek-ai/dsh-tool-bash-persistent`

- **Status**: Completed
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-tool-bash-persistent` (`packages/shell/tool-bash-persistent`)
- **Worktree**: `D:/autostack/.wt/musk-170/auto-musk` (`plan-170-dev`)

## Scope
Port `packages/shell/tool-bash-persistent/src/index.ts` (blob `ac8d11ef771775cbb4217304312ebb6c961bc7d7`, 488L) 1:1 to pure Auto (`packages/shell/tool-bash-persistent/src/index.at`):
- Exports `name` (`"tool-bash-persistent"`), `inject` (`['tools', 'terminals', 'workingDirectory']`), `Config`, and `apply(ctx, config)` (with `tbp_to_pos_int` + `TAG_FLOAT` safe-int normalization + `is_nullable` defaults).
- Bash-specific quoting (`quoteForBash` `$'...'`), wrapping (`printf`/`eval`/`__dsh_persistent_bash_status`), `trimTrailingNewline` (strips all trailing `\r?\n`), `commandOutput` (`^(\d+)\r?\n`, no wrapper stripping), `renderCaptured` (`[Command finished with exit code N]` for all defined exit codes including `0`), timeout trailer `TIMEOUT_STATUS_MARKER = '[Command timed out or OOM]'`, and `stty -echo; set +H` init handshake throwing `TerminalError(..., 'INIT_REJECTED')` on `exited` or `timeout`.
- Pure-Auto scalar UTF-16 `tbp_truncate_no_split`, `sh_st.creating` cleanup, and unconditional `tbp_disarm(dl)` across all exit/throw paths.

## Verification Results
- `check-source 170`: `PASS` (`manifests=397 vendor=9 symbols=4`)
- `compare 170` (pre-hardening): `PASS` (`vitest=26/26`, `pending=1`, `auto_cases=3`, `traces=6`, `bin_sha256=64f1a54f799e9089`)
- Post-hardening `tests.test_dsh_170_tool_bash_persistent`: `test_01`/`02`/`04` `OK` (`1260.810s`), `test_03_mutations_killed` `OK` (`801.355s`, 5/5 mutations killed by `"TS vs Auto divergence"`)
- Independent read-only review -> `VERDICT: PASS` (0 blocking, see [170-dsh-tool-bash-persistent.md](../../reviews/170-dsh-tool-bash-persistent.md))
- Delivery report -> [170-dsh-tool-bash-persistent.md](../../reports/170-dsh-tool-bash-persistent.md)
