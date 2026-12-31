# Delivery Report — PLAN-256 (`@deepseek-ai/dsh-subprocess-local` Slice 1/2)

- **Status**: Completed (9/17 leaf files; remaining 8 in `PLAN-257`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-subprocess-local` (Slice 1/2)
- **Depends On**: `027`, `043`, `082`, `104`, `111`, `112`
- **Artifacts**:
  - `packages/subprocess/subprocess-local/pac.at`
  - `packages/subprocess/subprocess-local/src/{managed_owner,control_spawn,linux_scope_selector,linux_execve,output,runner_protocol,shell_activity,terminal,windows_inspector}.at`
  - `packages/subprocess/subprocess-local/tests/dsh_subprocess_local_s1.spec.at`
  - `tools/dsh/probes/dsh-subprocess-local-s1{,-types}.ts`
  - `upstream/maps/packages/subprocess/subprocess-local/src/*.toml` (9 maps)
  - `upstream/dsh.lock` (`[leaves."256"]`)
  - `tools/dsh/verify.py` (`PLAN_SPECS["256"]`)
  - `tests/test_dsh_256_subprocess_local_s1.py`
  - `docs/reviews/256-dsh-subprocess-local-core.md`

## Verification Evidence
- `check-source 256`: PASS (`manifests=397 vendor=9 symbols=31`)
- `compare 256` @ `23427c7`: PASS (`vitest=30/30` + `15` naturally skipped POSIX-only tests across 6 Slice-1 upstream specs = `45` total, `auto_cases=3 traces=6 bin_sha256=48c7ea54a0125631`)
- `python -B -m unittest tests.test_dsh_256_subprocess_local_s1 -v`: `Ran 4 tests in 873.800s — OK`
  - `test_01_check_source_and_purity`: ok (0 `.rs`, 0 forbidden tokens, LF only)
  - `test_02_negative_tamper_rejected`: ok
  - `test_03_mutations_killed`: ok (5/5 logic/branch/state mutations killed with `TS vs Auto divergence`)
  - `test_04_compare_passes`: ok
- Independent Review (`067d14f3-e162-4c95-8026-fe399c3610c5`): Round-2 **`VERDICT: PASS` (0 blockers)**

## Key Gaps Deferred
- `linux-execve.toml`: `native_koffi_execve`
- `output.toml`: `host_spill_fs` (spill files, default stderr reporter, exit cleanup)
- `runner-protocol.toml`: `host_fs_launch_files`
- `shell-activity.toml`: `posix_rcfile_fs`
- `terminal.toml`: `native_node_pty`
- `windows-inspector.toml`: `native_koffi_win32`
