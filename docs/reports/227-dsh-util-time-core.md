# Delivery Report: PLAN-227 (`@deepseek-ai/dsh-util-time` Batch 1)

- **Package**: `@deepseek-ai/dsh-util-time` (4/6 source files; `cron.ts` and `rrule.ts` deferred in `scc_deferred_sources`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Deliverables**:
  - `packages/util/time/pac.at`
  - `packages/util/time/src/{instant,duration,recurrence,index}.at`
  - `packages/util/time/tests/dsh_util_time_core.spec.at`
  - `tools/dsh/probes/dsh-util-time-core{,-types}.ts`
  - `upstream/maps/packages/util/time/src/{instant,duration,recurrence,index}.toml`
  - `tests/test_dsh_227_util_time_core.py`
  - Lock/harness registration: `upstream/dsh.lock` (`[leaves."227"]`), `tools/dsh/verify.py` (`PLAN_SPECS["227"]`)
- **Verification**:
  - `check-source 227`: `PASS plan=227 commit=9c2670d3bce5275e0d1610272958121af87787bb manifests=397 vendor=9 symbols=14`
  - `compare 227`: `PASS plan=227 vitest=36/36 auto_cases=4 traces=4 bin_sha256=0d7d6347ed2189c6`
  - Independent review: `VERDICT: PASS` (`blocking_findings: 0`)
  - Full `unittest`: `Ran 4 tests in 1326.465s — OK` (8/8 mutations strictly killed by `"TS vs Auto divergence"`)
- **Unlocks**: `PLAN-228` (`packages/api/session-controller/src/index.ts`, closing `@deepseek-ai/dsh-api-session-controller` at 40/40).
