# PLAN-177: `@deepseek-ai/dsh-host-directory-picker-browse` (1/1 Complete Package)

- **Status**: Completed
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-host-directory-picker-browse` (`packages/host/directory-picker-browse`, 1/1 file, 324L)
- **Review**: [177-dsh-host-directory-picker-browse.md](../../reviews/177-dsh-host-directory-picker-browse.md) (`VERDICT: PASS`, 0 blocking)
- **Report**: [177-dsh-host-directory-picker-browse.md](../../reports/177-dsh-host-directory-picker-browse.md)

## Scope
Port `packages/host/directory-picker-browse/src/index.ts` (`01fe5b9cd23e9c3318ed94db4f0f4a1488e46ba5`) 1:1 to pure Auto:
- `fullyQualified`, `ListingCandidate`, `boundedInsert`, `raceAbort`, `ancestryCrumbs`, `directoryRow`, `Config`
- `BrowseDirectoryPicker` subclassing `DirectoryPicker` (inheriting `DirectoryPicker.prototype`), stable `browse` capability (`list`, `createDirectory`), `maxEntries` windowing + `truncated`, fully-qualified fence, single-segment validation, `EEXIST` -> `directory-exists`, injectable host-FS adapter (`set_browse_fs_ops` / `reset_browse_fs_ops`)

## Verification Results
- `check-source 177`: `PASS` (`manifests=397 vendor=9 symbols=6`)
- `compare 177`: `PASS` (`vitest=13/13`, `auto_cases=3`, `traces=6`, `bin_sha256=42f44f6984f9b608`)
- `tests.test_dsh_177_host_directory_picker_browse`: `test_02` OK, `test_04` OK, `test_01`+`test_03` `2/2 OK` (`783.716s`, 5/5 mutations killed by `"TS vs Auto divergence"`)
- Independent read-only review: `VERDICT: PASS` (0 blocking)
