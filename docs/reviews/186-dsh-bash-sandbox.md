# PLAN-186 Independent Review: `@deepseek-ai/dsh-bash-sandbox`

- **Plan**: [186-dsh-bash-sandbox.md](../plans/archived/186-dsh-bash-sandbox.md)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Reviewed Commit**: `53f10de`
- **Final Verdict**: **`PASS`** (0 blocking)

## Verification Summary

- `src/helpers.at` (`helpers.ts` `317faa42`) and `src/index.at` (`index.ts` `1cf112d3`) match pinned upstream behavior across `classifyDenial`, diagnostic re-exports, `SandboxBashExecutor extends LocalBashExecutor`, `inject`, `sandboxMode`, `resolve` policy fallback, `danger-full-access` passthrough, `executeArgv` + `onProcessDone`, `result()` memoization, `SandboxUnavailableError`, `runnerFailed`, and abort priority.
- `[leaves."186"]` and `PLAN_SPECS["186"]` sit strictly before `"201"`, with `win32` Vitest skip matching `windowsUnsupportedPackages` in `vitest.config.ts` @ `9c2670d3`.
- Purity verified: 0 `.rs` files in `packages/shell/bash-sandbox/`, LF-only, 0 forbidden tokens, 0 Desktop-owned files touched.
- Evidence: `check-source 186` PASS, `compare 186` PASS (`vitest=skip(probe)`, `auto_cases=3`, `traces=6`, `bin_sha256=7f4c1b1320ae704f`), `tests.test_dsh_186_bash_sandbox` `4/4 OK` (`1469.678s`, 5/5 mutations killed by `"TS vs Auto divergence"`).

## Non-Blocking Notes

1. `case_3` step 2 checks non-attributable spawn-error passthrough (missing `syscall` and `/ws` registration); positive `SandboxUnavailableError`/`runnerFailed` is already covered in step 1.
2. `case_3` does not include an explicit upstream abort trace step despite its case name.
3. Off-`win32` `expected_vitest_count=57` in `verify.py` should be re-checked on Linux CI (reviewer counted 72 static + expanded `it`/`it.each` cases across `sandbox.spec.ts`, `foreground-timeout.spec.ts`, and `partial-landlock.spec.ts`).
4. `map_confined_err` checks optional `confined.runnerProgram` before falling back to `confined.argv[0]`.
5. `sbe_err_str` returns `"Error"` for non-string values lacking a string `message`.
