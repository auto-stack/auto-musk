# PLAN-173: `@deepseek-ai/dsh-tool-lsp` (Complete Package 2/2)

- **Status**: In progress
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-tool-lsp` (`packages/lsp/tool-lsp`, **2/2 complete package**, 438L)
- **Worktree**: `D:/autostack/.wt/musk-173/auto-musk` (`plan-173-dev`)

## Scope
Port both source files 1:1 to pure Auto:
1. `packages/lsp/tool-lsp/src/render.ts` (`59fd8b273b62df610015c3a0aadd1a79402bb396`, 193L) -> `src/render.at`
2. `packages/lsp/tool-lsp/src/index.ts` (`3a3314a44e97ff08bcecce405d6020c4f11c2048`, 245L) -> `src/index.at`

## Verification Plan
- `python -B tools/dsh/verify.py check-source 173 --repo D:/github/deepseek-harness` -> PASS
- `python -B tools/dsh/verify.py compare 173 --repo D:/github/deepseek-harness` -> PASS (upstream `render.spec.ts` + `tool-lsp.spec.ts` + `load-path.spec.ts` + `integration.spec.ts`, 3 Auto/TS parity cases, 6 traces)
- `python -B -m unittest tests.test_dsh_173_tool_lsp -v` -> 4/4 OK (5/5 mutations killed by `"TS vs Auto divergence"`)
- Independent read-only review (`VERDICT: PASS`, 0 blocking)
- Rebase onto `main` + `range-diff` + `wt-guard.ps1` + `--ff-only` merge + post-merge verify (`3/3 OK`)
