# PLAN-171: `@deepseek-ai/dsh-tool-fs-search` Core (Slice 1/2)

- **Status**: In progress
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-tool-fs-search` (`packages/fs/tool-fs-search`, Slice 1/2: 3/6 files, 618L)
- **Worktree**: `D:/autostack/.wt/musk-171/auto-musk` (`plan-171-dev`)

## Scope
Port the 3 core files 1:1 to pure Auto (deferring `glob.ts`, `grep.ts`, `index.ts` to `PLAN-172`):
1. `packages/fs/tool-fs-search/src/direct-call.ts` (`d2eaa83c3724cb4ece550167105467735ee70e8a`, 28L) -> `src/direct_call.at`
2. `packages/fs/tool-fs-search/src/search-core.ts` (`970846b99a6d00d1a2f1fa259d0250f6e7fab64f`, 385L) -> `src/search_core.at`
3. `packages/fs/tool-fs-search/src/presentation.ts` (`5597c743788e3bac7a5d60f71f50fe479d1bc4db`, 205L) -> `src/presentation.at`

## Verification Plan
- `python -B tools/dsh/verify.py check-source 171` -> PASS
- `python -B tools/dsh/verify.py compare 171` -> PASS (upstream `presentation.spec.ts` + `rg-path.spec.ts` + `load-path.spec.ts`, 3 Auto/TS parity cases, 6 traces)
- `python -B -m unittest tests.test_dsh_171_tool_fs_search_core -v` -> 4/4 OK (5/5 mutations killed by `"TS vs Auto divergence"`)
- Independent read-only review (`VERDICT: PASS`, 0 blocking)
- Rebase onto `main` + `range-diff` + `wt-guard.ps1` + `--ff-only` merge + post-merge verify (`3/3 OK`)
