# PLAN-171: `@deepseek-ai/dsh-tool-fs-search` Core (Slice 1/2)

- **Status**: Completed
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-tool-fs-search` (`packages/fs/tool-fs-search`, Slice 1/2: 3/6 files, 618L)
- **Review**: [171-dsh-tool-fs-search-core.md](../../reviews/171-dsh-tool-fs-search-core.md) (`PASS`, 0 blocking)
- **Report**: [171-dsh-tool-fs-search-core.md](../../reports/171-dsh-tool-fs-search-core.md)

## Scope
Port the 3 core files 1:1 to pure Auto (deferring `glob.ts`, `grep.ts`, `index.ts` to `PLAN-172`):
1. `packages/fs/tool-fs-search/src/direct-call.ts` (`d2eaa83c3724cb4ece550167105467735ee70e8a`, 28L) -> `src/direct_call.at`
2. `packages/fs/tool-fs-search/src/search-core.ts` (`970846b99a6d00d1a2f1fa259d0250f6e7fab64f`, 385L) -> `src/search_core.at`
3. `packages/fs/tool-fs-search/src/presentation.ts` (`5597c743788e3bac7a5d60f71f50fe479d1bc4db`, 205L) -> `src/presentation.at`

## Verification Results
- `python -B tools/dsh/verify.py check-source 171` -> `PASS` (`manifests=397 vendor=9 symbols=18`)
- `python -B tools/dsh/verify.py compare 171` -> `PASS` (`vitest=22/22`, `auto_cases=3`, `traces=6`, `bin_sha256=b8b21f280a1eb11e`)
- `python -B -m unittest tests.test_dsh_171_tool_fs_search_core -v` -> `4/4 OK` (`1099.510s`, 5/5 mutations killed by `"TS vs Auto divergence"`)
- Independent read-only review (`e488f6b9-0f43-49cd-acda-9a679317a1aa`) -> `VERDICT: PASS` (0 blocking, 10 non-blocking)
