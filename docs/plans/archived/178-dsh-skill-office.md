# PLAN-178: `@deepseek-ai/dsh-skill-office` (1/1 Complete Package)

- **Status**: Completed
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-skill-office` (`packages/skill/skill-office`, 1/1 file, 141L)
- **Review**: [178-dsh-skill-office.md](../../reviews/178-dsh-skill-office.md) (`VERDICT: PASS`, 0 blocking)
- **Report**: [178-dsh-skill-office.md](../../reports/178-dsh-skill-office.md)

## Scope
Port `packages/skill/skill-office/src/index.ts` (`f66f59b5053a49e8f8d9305e5f62db6fb458e401`) 1:1 to pure Auto:
- `PythonEnvironment`, `Config`, `ResolvedConfig`, `name`, `inject`, `Config` schema, `apply`
- Pure-Auto YAML frontmatter parser (handling non-string scalars, `null`/bare scalar frontmatter, CRLF-preserving body slice, empty delimiter rejection), `persistentReadFailure` (`ENOENT`/`ENOTDIR`), `reportedFailures` deduplication & recovery, `list` (`BUNDLED_SKILL_RANK`, normalized `/` `resourceBase.path`, `complete`), `get` (appending `## Python environment` ONLY for `office-docx`/`office-pptx`/`office-xlsx`, `control.invalidate()` on persistent failure vs rethrow on transient failure)

## Verification Results
- `eca19cc`: `check-source 178` `PASS` (`manifests=397 vendor=9 symbols=6`), `compare 178` `PASS` (`vitest=27/27`, `auto_cases=3`, `traces=6`, `bin_sha256=7f90ca941a8eaed5`), `tests.test_dsh_178_skill_office` `4/4 OK` (`1149.767s`, 5/5 mutations killed by `"TS vs Auto divergence"`)
- `071c91f` (review fix): `test_01_check_source_and_purity` + `test_04_compare_parity` `2/2 OK` (`235.311s`), independent round-2 review `VERDICT: PASS` (0 blocking)
