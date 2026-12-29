# PLAN-169: `@deepseek-ai/dsh-tool-pwsh-persistent`

- **Status**: Completed
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-tool-pwsh-persistent` (`packages/shell/tool-pwsh-persistent`)
- **Worktree**: `D:/autostack/.wt/musk-169/auto-musk` (`plan-169-dev`)

## Scope
Port `packages/shell/tool-pwsh-persistent/src/index.ts` (blob `69c2ef9990d35fd78c336404e03600d0c70a3753`, 500L) 1:1 to pure Auto (`packages/shell/tool-pwsh-persistent/src/index.at`):
- Exports `name` (`"tool-pwsh-persistent"`), `inject` (`['tools', 'terminals', 'workingDirectory']`), `Config`, and `apply(ctx, config)`.
- `quoteForPwsh` / `wrapCommand`, pure-Auto scalar UTF-16 `tpp_truncate_no_split`, `commandOutput` (`^(\d+) *\r?\n`), `partialOutput`, `retainedScrollback`, `renderCaptured` (`[exit code: N]` only when non-zero), `renderShellExitStatus`, `respondToSessionExit`.
- `persistentShells` keyed by owner `container_id()`, `ctx.effect` & `owner.ctx.effect` cleanup, `sh_st.creating` removal, init rollback, per-owner `serialized` queue, and unconditional `deadline` disposal (`tpp_disarm`) across all exit/throw paths.

## Verification Results
- `check-source 169`: `PASS` (`manifests=397 vendor=9 symbols=4`)
- `compare 169`: `PASS` (`vitest=48/48`, `auto_cases=3`, `traces=6`, `bin_sha256=d289a28550e4b20b`)
- `python -B -m unittest tests.test_dsh_169_tool_pwsh_persistent -v`: `4/4 OK` (`1251.747s`, 5/5 mutations killed by `"TS vs Auto divergence"`)
- Independent read-only review -> Round 2 `VERDICT: PASS` (0 blocking, see [169-dsh-tool-pwsh-persistent.md](../../reviews/169-dsh-tool-pwsh-persistent.md))
- Delivery report -> [169-dsh-tool-pwsh-persistent.md](../../reports/169-dsh-tool-pwsh-persistent.md)
