# Independent Review — PLAN-264 (`@deepseek-ai/dsh-tool-workspace-dependencies`)

- **Reviewer**: `PLAN-264 Independent Reviewer` (`fb7a08ce-8bb6-418d-8426-75e89ad70b19`)
- **Commit Reviewed**: `af29e331c2889713179973e451eb51a4a17a7db1` (`af29e33`; test-only mutation fix `a717e16` did not alter `src/`)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Verdict**: **`VERDICT: PASS` (0 blockers)**

## Findings Summary
1. **Source Parity (`index.at` vs `index.ts`)**:
   - `PLUGIN_NAME`, `inject_services` (`["tools"]`), `config_schema` (`source` required `min(1)`, `root` optional `min(1)`): exact match.
   - `parse_primary_runtime`: flat vs legacy `components`, mixed-field rejection, version/sha256/platform/arch/dist-map regex checks, normalized duplicate dist name check, legacy `numpy`/`pandas` conflict check, `components` omitted: exact match.
   - `read_primary_runtime`, `primary_runtime_python_aliases`, `copy_primary_runtime`, `workspace_dependency_paths`, `resolve_primary_runtime`, and `install_primary_runtime` (full atomic staging/previous-tree recovery/manifest-equality fast-path/rollback/`finally` cleanup): match upstream protocol.
   - `apply(ctx, config)`: absolute path checks, `ctx.effect` dispose settle, `define_tool` `load_workspace_dependencies` schema/description/`presentCall`/`output.schema`/`tools.register`. Compact JSON `output.render` documented in `[gaps]`.
2. **Lock & Symbol Map**: All 4 blob hashes, `expected_static_imports`, `expected_type_imports`, `depends_on = ["022", "027", "058"]`, and all 11 mapped symbols + `[gaps]` verified against `9c2670d3`.
3. **Purity & Scope**: Zero `.rs`, zero CRLF, zero `pub use`, zero forbidden tokens, clean scope.
4. **Mutation Strength**: All 5 unique-anchor mutations killed with strict `TS vs Auto divergence` (`leak_legacy_components_field` replaced `skip_legacy_components_norm` in `a717e16`; `test_03_mutations_killed` passed in `1748.677s`).

## Non-Blocking Notes
- `tool_exec` caches raw promise `p` before attaching `.catch(...)` reset callback (settlement/reset still work properly for concurrent callers).
- `inst_swap_err`/`inst_cleanup_ok` preserve `origErr`/return `paths` on double-failure cleanup paths.
- `wd_dirname` returns input unchanged for root-level or trailing-slash paths.
- Differential probe covers `parse_primary_runtime`, `workspace_dependency_paths`, and `apply`; async fs/host functions rely on code inspection + upstream Vitest (`82/82` + 4 upstream win32 `skipIf`).
