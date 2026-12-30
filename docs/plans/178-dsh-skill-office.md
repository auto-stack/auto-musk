# PLAN-178: `@deepseek-ai/dsh-skill-office` (1/1 Complete Package)

- **Status**: In progress
- **Upstream Anchor**: `D:/github/deepseek-harness` @ `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-skill-office` (`packages/skill/skill-office`, 1/1 file, 141L)
- **Worktree**: `D:/autostack/.wt/musk-178/auto-musk` (`plan-178-dev`)

## Scope
Port `packages/skill/skill-office/src/index.ts` (`f66f59b5053a49e8f8d9305e5f62db6fb458e401`) 1:1 to pure Auto:
- `PythonEnvironment`, `Config`, `ResolvedConfig`, `name`, `inject`, `Config` schema, `apply`
- Pure-Auto YAML frontmatter parser, `persistentReadFailure` (`ENOENT`/`ENOTDIR`), `reportedFailures` deduplication & recovery, `list` (`BUNDLED_SKILL_RANK`, normalized `/` `resourceBase.path`, `complete`), `get` (appending `## Python environment` ONLY for `office-docx`/`office-pptx`/`office-xlsx`, `control.invalidate()` on persistent failure vs rethrow on transient failure)

## Verification Plan
- `python -B tools/dsh/verify.py check-source 178 --repo D:/github/deepseek-harness`
- `python -B tools/dsh/verify.py compare 178 --repo D:/github/deepseek-harness` (3 upstream specs: `12` Vitest tests, 3 Auto/TS parity cases, 6 traces)
- `python -B -m unittest tests.test_dsh_178_skill_office -v` (5/5 mutations killed by `"TS vs Auto divergence"`)
- Independent read-only review (`VERDICT: PASS`, 0 blocking)
- Rebase onto `main` + `range-diff` + `wt-guard.ps1` + `--ff-only` merge + post-merge verify (`3/3 OK`)
