# PLAN-257 — `@deepseek-ai/dsh-subprocess-local` Slice 2/2 (8/17 Closure, `packages/subprocess/*` 100%)

- **Status**: In Progress (`plan-257-dev`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-subprocess-local` (Slice 2/2 closure; closes `packages/subprocess/*` 100%)
- **Depends On**: `027`, `043`, `082`, `104`, `111`, `112`, `256`

## Scope (8/17)
- `src/process-inspector.ts` → `process_inspector.at`
- `src/spawn.ts` → `local_spawn.at` (reserved keyword `spawn`)
- `src/runner-launch.ts` → `runner_launch.at`
- `src/spawn-runner.ts` → `spawn_runner.at`
- `src/bin.ts` → `bin.at`
- `src/linux-scope.ts` → `linux_scope.at`
- `src/windows-job.ts` → `windows_job.at`
- `src/index.ts` → `index.at`

## Verification Contract
- `tools/dsh/verify.py check-source 257`
- `tools/dsh/verify.py compare 257` (Slice-2 upstream specs)
- `python -B -m unittest tests.test_dsh_257_subprocess_local -v` (4/4 OK, 5/5 logic mutations killed)
- Independent read-only review (`VERDICT: PASS`, 0 blockers)
