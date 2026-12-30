# PLAN-193 Delivery Report — `@deepseek-ai/dsh-tool-fs` Slice 3/4 (18/21 files)

- **Package**: `@deepseek-ai/dsh-tool-fs` (Slice 3/4: `patch/{types,plan,preflight,execute,index}.ts`, `apply-patch-output.ts`, `apply-patch-presentation.ts`, `apply-patch.ts`; remaining 3 files deferred to `PLAN-194`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Branch Commits**: `71d6708fa26d9863bc054f9f6711312ae267627d` + `f6ac0113e92fb7540dd9bf674536d435280f6323`
- **Review Verdict**: `VERDICT: PASS` ([review](../reviews/193-dsh-tool-fs-patch.md))

## Verification Results

- `check-source 193`: `PASS` (`manifests=397 vendor=9 symbols=19`)
- `compare 193` (`f6ac011`): `PASS` (`vitest=76/76`, `pending=6`, `total=82` across `apply-patch.spec.ts`, `apply-patch-presentation.spec.ts`, and `patch/{resolution,preflight,commit,success}.spec.ts`; `auto_cases=3`, `traces=6`, `bin_sha256=fd18b4ca0356d447`)
- `tests.test_dsh_193_tool_fs_patch` (`f6ac011`, `task-49020`): `4/4 OK` (`1465.652s`, 5/5 unique mutations killed by `"TS vs Auto divergence"`)
- Purity: zero `.rs` files in `packages/fs/tool-fs/`, LF-only, zero forbidden tokens, zero `.pyc` tracked.

## Disclosed Gaps

- `patch/execute.toml`: `commit.spec.ts` `'retains earlier writes when the provider denies a move destination outside writable roots'` uses `resolve(process.cwd(), 'patch-commit-outside-root')`, which lands inside `os.tmpdir()` (writable under `workspace-write`) when `verify.py` stages `rc/` under `%TEMP%`; excluded via `PlanSpec.vitest_exclude_names` (plus 5 Windows symlink/chmod skips in upstream specs).
