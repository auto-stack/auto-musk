# PLAN-172: `@deepseek-ai/dsh-tool-fs-search` Tools & Plugin Entry (Slice 2/2)

- **Status**: In progress
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-tool-fs-search` (`packages/fs/tool-fs-search`, Slice 2/2: closes 6/6 files, 916L)
- **Worktree**: `D:/autostack/.wt/musk-172/auto-musk` (`plan-172-dev`)

## Scope
Port the remaining 3 files 1:1 to pure Auto (building on `PLAN-171`'s verified `direct_call.at`, `search_core.at`, `presentation.at`):
1. `packages/fs/tool-fs-search/src/glob.ts` (`0552736c6810742c9442c860949be8b02486d3e7`, 385L) -> `src/glob.at`
2. `packages/fs/tool-fs-search/src/grep.ts` (`ef4f33df26370db8322526cd18cf03b7cc80e1a7`, 370L) -> `src/grep.at`
3. `packages/fs/tool-fs-search/src/index.ts` (`9b81eb458493f7e3ba21f066599a896592f27f03`, 161L) -> `src/index.at`

## Verification Plan
- `python -B tools/dsh/verify.py check-source 172 --repo D:/github/deepseek-harness` -> PASS
- `python -B tools/dsh/verify.py compare 172 --repo D:/github/deepseek-harness` -> PASS (upstream `tools.spec.ts` + `integration.spec.ts`, 3 Auto/TS parity cases, 6 traces)
- `python -B -m unittest tests.test_dsh_172_tool_fs_search -v` -> 4/4 OK (5/5 mutations killed by `"TS vs Auto divergence"`)
- Independent read-only review (`VERDICT: PASS`, 0 blocking)
- Rebase onto `main` + `range-diff` + `wt-guard.ps1` + `--ff-only` merge + post-merge verify (`3/3 OK`)
