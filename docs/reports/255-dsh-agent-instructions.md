# Delivery Report — PLAN-255 (`@deepseek-ai/dsh-agent-instructions`)

- **Status**: Completed (6/6 source closure)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-agent-instructions` (6/6 closure)
- **Depends On**: `022`, `027`, `035`, `036`, `046`, `047`, `048`, `050`, `051`, `052`, `055`, `056`, `057`, `058`, `066`, `069`
- **Artifacts**:
  - `packages/context/agent-instructions/pac.at`
  - `packages/context/agent-instructions/src/{config,digest,render,files,state,index}.at`
  - `packages/context/agent-instructions/tests/dsh_agent_instructions.spec.at`
  - `tools/dsh/probes/dsh-agent-instructions{,-types}.ts`
  - `upstream/maps/packages/context/agent-instructions/src/{config,digest,render,files,state,index}.toml`
  - `upstream/dsh.lock` (`[leaves."255"]`)
  - `tools/dsh/verify.py` (`PLAN_SPECS["255"]`)
  - `tests/test_dsh_255_agent_instructions.py`
  - `docs/reviews/255-dsh-agent-instructions.md`

## Verification Evidence
- `check-source 255`: PASS (`manifests=397 vendor=9 symbols=52`)
- `compare 255` @ `d74fb1e`: PASS (`vitest=202/202` + `4` pending on win32, `auto_cases=3 traces=6 bin_sha256=fcf2fee57b60a235`)
  - Windows `vitest_exclude_names` (3 unprivileged `EPERM: operation not permitted, symlink` tests):
    1. `follows a symlinked instruction file to its target content`
    2. `follows a symlinked instruction file through ctx.fs to its target content`
    3. `removes a previously loaded instruction file once it resolves to a directory through a symlink`
  - Plus 1 upstream `it.skipIf(process.platform === 'win32')` unreadable-file test.
- `python -B -m unittest tests.test_dsh_255_agent_instructions -v`: `Ran 4 tests in 1048.877s — OK`
  - `test_01_check_source_and_purity`: ok (0 `.rs`, 0 forbidden tokens, LF only)
  - `test_02_negative_tamper_rejected`: ok
  - `test_03_mutations_killed`: ok (5/5 logic/branch/state mutations killed with `TS vs Auto divergence`)
  - `test_04_compare_passes`: ok
- Independent Review (`f5236536-d786-48c7-a2a9-1fcfd57c806a`): Round-2 **`VERDICT: PASS` (0 blockers)**

## Key Gaps Deferred
- `files.toml`: `node_fs_fallback`, `baseline_fs_traversal`, `stream_text_async_iterable`
- `state.toml`: `async_fs_reconcile`
- `index.toml`: `plugin_hook_wiring` (`agent/pre-step`, `tools/result`, `session/event`)

## Rebase Note
- Rebased cleanly over Desktop `PLAN-218` (`3d041ad`); `git range-diff` verified exact patch equivalence:
  - `695a771 -> ce61e9b` (append-only context shift after `218` in `upstream/dsh.lock` and `tools/dsh/verify.py`)
  - `d74fb1e -> 247ce57` (identical)
  - `854b95c -> 8d516ba` (identical)
