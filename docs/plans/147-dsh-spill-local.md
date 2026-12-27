# PLAN-147 — Port `@deepseek-ai/dsh-spill-local` (3/3 complete, closes `packages/spill/`)

## Metadata
- **Status**: `in_progress`
- **Package**: `@deepseek-ai/dsh-spill-local` (`packages/spill/spill-local/`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Upstream Manifest**: `packages/spill/spill-local/package.json` (`50f33454356d00365f53d72d467f16b745eb7ef8`)
- **Files (3/3)**:
  - `src/store.ts` (`ba518cf035f817ff13df6f9e57de7738f5213f77`) -> `packages/spill/spill-local/src/store.at`
  - `src/cleanup.ts` (`cbe9fbe307f801382ba3a6422b37f40809df01be`) -> `packages/spill/spill-local/src/cleanup.at`
  - `src/index.ts` (`feb9f32fb30c37aecd3f405acac78767c79f273a`) -> `packages/spill/spill-local/src/index.at`
- **Vitest Specs**:
  - `tests/spill-local.spec.ts` (`88e8112bc3f508b2da9426438eca52e4de530465`)
  - `tests/loader-composition.spec.ts` (`cf634fbc38a95832aa4137b1061c49f9a47ffd2a`)
- **Depends On**: `["010", "022", "027", "086", "093"]`

## Scope
Pure Auto port of `@deepseek-ai/dsh-spill-local`, completing `packages/spill/` 3/3:
1. Cordis-free local storage mechanics (`DEFAULT_ROOT_PREFIX`, `isErrno`, `privateRoot`, `encodeSegment`, `sessionDir`, `saveTextFile`).
2. Startup cleanup sweep (`discoverDefaultRoots`, `gatherSweepRoots`, `sweepSpillRoots`) with exact `dsh-spill-[A-Za-z0-9]{6}` and `session-[0-9a-f]{12}` matching, symlink rejection, POSIX owner/mode/ancestor protection, alias deduplication, best-effort warning containment, and empty-dir / prior-default-root pruning.
3. `LocalSpillStore` service plugin extending `SpillStore`, config schema (`root`, `cleanupPeriodDays` step 1 min 0 default 30), fiber-owned non-blocking startup sweep awaited during disposal, and `saveText`.
4. Uses a pure-Auto in-memory VFS seam (matching `PLAN-140` `dsh-storage-json` convention) with zero `.rs`, zero `extern "C"`, and zero `use.rs`.

## Verification Plan
- `check-source 147`: manifest, primary + 2 peer blobs, imports, symbol maps, barrel-only imports.
- `compare 147`: full upstream Vitest suite (2 specs), `tsc` typeprobe (`ts_typeprobe_cordis_dts=True`), and 5-case TS vs Auto differential trace parity.
- `tests/test_dsh_147_spill_local.py`: purity, negative tamper rejection, 5 uniquely anchored mutations killed by `"TS vs Auto divergence"`.
- Fresh read-only independent review before merge/archive.
