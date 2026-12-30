# PLAN-177: `@deepseek-ai/dsh-host-directory-picker-browse` (1/1 Complete Package)

- **Status**: In progress
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-host-directory-picker-browse` (`packages/host/directory-picker-browse`, 1/1 file, 324L)
- **Worktree**: `D:/autostack/.wt/musk-177/auto-musk` (`plan-177-dev`)

## Scope
Port `packages/host/directory-picker-browse/src/index.ts` (`01fe5b9cd23e9c3318ed94db4f0f4a1488e46ba5`) 1:1 to pure Auto:
- `fullyQualified`, `ListingCandidate`, `boundedInsert`, `raceAbort`, `ancestryCrumbs`, `directoryRow`, `Config`
- `BrowseDirectoryPicker` subclassing `DirectoryPicker` (inheriting `DirectoryPicker.prototype`), stable `browse` capability (`list`, `createDirectory`), `maxEntries` windowing + `truncated`, fully-qualified fence, single-segment validation, `EEXIST` -> `directory-exists`, injectable host-FS adapter (`set_browse_fs_ops` / `reset_browse_fs_ops`)

## Verification Plan
- `python -B tools/dsh/verify.py check-source 177 --repo D:/github/deepseek-harness`
- `python -B tools/dsh/verify.py compare 177 --repo D:/github/deepseek-harness` (upstream `service.spec.ts`, 13 Vitest cases, 3 Auto/TS parity cases, 6 traces)
- `python -B -m unittest tests.test_dsh_177_host_directory_picker_browse -v` (5/5 mutations killed by `"TS vs Auto divergence"`)
- Independent read-only review (`VERDICT: PASS`, 0 blocking)
- Rebase onto `main` + `range-diff` + `wt-guard.ps1` + `--ff-only` merge + post-merge verify (`3/3 OK`)
