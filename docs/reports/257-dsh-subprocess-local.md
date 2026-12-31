# Delivery Report — PLAN-257 (`@deepseek-ai/dsh-subprocess-local` Slice 2/2)

- **Status**: Completed (17/17 closure — **closes `packages/subprocess/*` 100%**)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-subprocess-local` (Slice 2/2; combined with `PLAN-256` closes 17/17 source files and 16/16 `.spec.ts` suites)
- **Depends On**: `027`, `043`, `082`, `104`, `111`, `112`, `256`
- **Artifacts**:
  - `packages/subprocess/subprocess-local/src/{process_inspector,local_spawn,runner_launch,spawn_runner,bin,linux_scope,windows_job,index}.at`
  - `packages/subprocess/subprocess-local/tests/dsh_subprocess_local.spec.at`
  - `tools/dsh/probes/dsh-subprocess-local{,-types}.ts`
  - `upstream/maps/packages/subprocess/subprocess-local/src/{process-inspector,spawn,runner-launch,spawn-runner,bin,linux-scope,windows-job,index}.toml`
  - `upstream/dsh.lock` (`[leaves."257"]`)
  - `tools/dsh/verify.py` (`PLAN_SPECS["257"]`)
  - `tests/test_dsh_257_subprocess_local.py`
  - `docs/reviews/257-dsh-subprocess-local.md`

## Verification Evidence
- `check-source 257`: PASS (`manifests=397 vendor=9 symbols=48`)
- `compare 257` @ `6890c75`: PASS (`vitest=156/156` + `10` pending on win32, `auto_cases=3 traces=6 bin_sha256=97adec1ed36057ac`)
  - Windows `vitest_exclude_names` (2 unprivileged `EPERM: operation not permitted, symlink` tests in `spawn-runner.spec.ts`):
    1. `contains cleanup failures and removes a substituted symlink only`
    2. `resolves Windows executables with target-cwd and PATH search semantics`
  - Plus 8 naturally skipped POSIX-only tests across the 10 Slice-2 suites (`166` total).
- `python -B -m unittest tests.test_dsh_257_subprocess_local -v`: `Ran 4 tests in 933.389s — OK`
  - `test_01_check_source_and_purity`: ok (0 `.rs`, 0 forbidden tokens, LF only)
  - `test_02_negative_tamper_rejected`: ok
  - `test_03_mutations_killed`: ok (5/5 logic/branch/state mutations killed with `TS vs Auto divergence`)
  - `test_04_compare_passes`: ok
- Independent Review (`e3151957-67e0-49bc-990b-79ef652400e2`): Round-2 **`VERDICT: PASS` (0 blockers)**

## Key Gaps Deferred
- `process-inspector.toml`: `posix_proc_and_kill` (default `/proc`, POSIX `kill`, `LinuxProcessInspector`/`MacProcessInspector`)
- `spawn.toml`: `host_child_process` (live `child_process`, `killGroup`, `taskkillProcessTree`, `bindManagedProcess`)
- `runner-launch.toml`: `host_runner_env_fs` (`spawnRunnerInvocation`, `runnerInvocationAvailable`, `runnerEnvironment`, `targetEnvironment`)
- `spawn-runner.toml`: `native_runner_exec`
- `bin.toml`: `cli_entrypoint`
- `linux-scope.toml`: `linux_systemd_runtime`
- `windows-job.toml`: `native_win32_job`
- `index.toml`: `native_subprocess_runtime`
