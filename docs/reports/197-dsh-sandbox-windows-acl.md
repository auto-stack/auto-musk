# PLAN-197 Delivery Report — `@deepseek-ai/dsh-sandbox-windows-acl` (11/11 Closure)

- **Package**: `@deepseek-ai/dsh-sandbox-windows-acl` (Slice 2/2, 11/11 files closed; `scc_deferred_sources = []`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb`
- **Commits on `plan-197-dev` (pre-rebase)**:
  - `2179988`: `feat(dsh): port @deepseek-ai/dsh-sandbox-windows-acl (PLAN-197)`
  - `e459d00`: `fix(dsh-sandbox-windows-acl): preserve uint32 exit codes and reject wait_inherit promise on error (PLAN-197)`
  - `dcd9bf1`: `test(dsh-sandbox-windows-acl): record dispose getNamedSecurityInfoW count to kill standing-flag mutation (PLAN-197)`
  - `5a5e23b`: `test(dsh-sandbox-windows-acl): trigger clean trace divergence for missing-ws mutation (PLAN-197)`

## Verification Summary
- `check-source 197`: PASS (`manifests=397 vendor=9 symbols=11`)
- `compare 197`: PASS (`vitest=35/35 auto_cases=3 traces=6 bin_sha256=ae000d0040cf394d`)
- `test_01`/`test_02`/`test_04`: PASS on `dcd9bf1`
- `test_03_mutations_killed`: 5/5 killed with `TS vs Auto divergence` on `5a5e23b` (`1400.995s`)
- Independent read-only review: Round-2 `VERDICT: PASS` (`e459d00`, 0 blockers)

## Key Notes
- Renamed `src/spawn.ts` target to `src/acl_spawn.at` because `spawn` is a reserved Auto keyword.
- Flattened nested `skills` `.share()` + move calls in `dsh_sandbox_windows_acl.spec.at` to avoid `rustc E0381`.
- Preserved full-width uint32 NTSTATUS exit codes via `wait_for_exit -> JsVal` and float-tag preservation in `runner.at`.
