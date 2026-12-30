# PLAN-185 Independent Review: `@deepseek-ai/dsh-workspace-changes` Slice 2/2

- **Plan**: [185-dsh-workspace-changes.md](../plans/archived/185-dsh-workspace-changes.md)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Reviewed Commit**: `878a2aa0a2ce1b40a427b91f5697cedeb4a35f4e`
- **Final Verdict**: **`PASS`** (0 blocking)

## Verification Summary

- Upstream blobs and import lists match pinned `9c2670d3bce5275e0d1610272958121af87787bb` verbatim (`recorder.ts` `d0abb9e7`, `index.ts` `1448153e`, `package.json` `b192fde8`, `plugin.spec.ts` `7d86ad36`).
- `TurnRecorder` (`src/recorder.at`) and plugin (`src/index.at`) match upstream behavior on serialization, baseline caching/failure handling, first-mutation capture, `end` deduplication, `OVERSIZED` sentinel, `abort_signal_any`, disposal silence/cleanup, `gitlink`/ignored/temp-root filtering, `maxFiles` capping, `Config` defaults/positive-integer errors, `eligible`, `resolve_git` (`darwin` `xcode-select`), `ctx.effect`, `ctx.provide`, and all 7 `ctx.on` hooks.
- `[leaves."185"]` (`scc_deferred_sources = []`) and `PLAN_SPECS["185"]` (`47/1/48` win32 matching upstream `it.skipIf(process.platform === 'win32')`) sit strictly before `"201"`.
- Purity verified: 0 `.rs` files in `packages/deliverables/workspace-changes/`, LF-only, 0 forbidden tokens, `paths.at` untouched, 0 Desktop-owned files touched.
- Evidence: `check-source 185` PASS, `compare 185` PASS (`vitest=47/47`, `auto_cases=3`, `traces=6`, `bin_sha256=7ef20448b59fe6d9`), `tests.test_dsh_185_workspace_changes` `4/4 OK` (`1964.479s`, 5/5 mutations killed by `"TS vs Auto divergence"`).

## Non-Blocking Notes

1. `index.at:195-219, 248-255`: cleared slots in `recorders`/`byId` are not reused on future `arr_push`, and `wc_id_delete` writes `""` instead of `null`.
2. `index.at:42-44, 520`: `mutations` uses an array rather than ES `WeakMap` (disclosed in `index.toml` `[gaps]`).
3. `recorder.at:100-113`: `rec_err_str` returns `"Error"` for non-string, non-Error thrown values without `.message`.
4. `recorder.at:581-609`: synchronous throw from `start_task`/`start_with_paths` helpers would bypass `start_fail`.
5. `recorder.at:449-471`: `rec_process_captured` recurses when skipping uncovered-false files.
6. `recorder.at:386-402`: `rec_sort_listed` uses an exchange sort (not strictly stable).
