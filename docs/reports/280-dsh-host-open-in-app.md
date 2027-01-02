# Report — PLAN-280 (`@deepseek-ai/dsh-host-open-in-app`)

- **Package**: `@deepseek-ai/dsh-host-open-in-app` (`packages/host/open-in-app`, 6/6 closure — closes `packages/host/*` 100%)
- **Pinned Upstream**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Implementation Commit**: `45d78b1`
- **Verification**:
  - `check-source 280`: PASS (`manifests=397 vendor=9 symbols=29`)
  - `compare 280`: PASS (`vitest=63/63 auto_cases=3 traces=3 bin_sha256=0802f2c6113a5a95`)
  - `python -B -m unittest tests.test_dsh_280_host_open_in_app -v`: `Ran 4 tests in 1634.723s — OK` (5/5 mutations killed with `TS vs Auto divergence`)
  - Independent read-only review (`5476ca3e`): `VERDICT: PASS` (0 blockers, 5 non-blocking notes)
- **Key Findings Fixed During Port**:
  - `packages/util/launch-environment` was already ported in `PLAN-034` (`launch_environment`); cleanly reset duplicate attempt and reused `PLAN-034` untouched.
  - Auto reserved keywords discovered: `shared`, `view`, `routes` (`src/shared.at` → `src/routes_shared.at`, `view` → `reg_view`, `route`/`routes` → `rt_obj`/`route_map`).
  - `take_thrown_val(e_msg)` (1 arg), Schemastery `.step(JsVal.of_int(1)).min(...).max(...).required(true).raw` / `Schema`, `List.push`/`List.set` whole-local `.move` including constants.
  - `native_command.desktop_entry.nc_fs_readdir` returns `{ name, path, is_dir }` objects; `probe_readdir` normalizes to string names. `nc_fs_read_bytes` returns `undefined` for text-written files; `ic_read_bytes` falls back to `nc_fs_read_text`.
