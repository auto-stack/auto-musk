# PLAN-256 — `@deepseek-ai/dsh-subprocess-local` Slice 1/2 (9/17 Leaf Files)

- **Status**: In Progress (`plan-256-dev`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-subprocess-local` (Slice 1/2; remaining 8 files in `PLAN-257`)
- **Depends On**: `027`, `043`, `082`, `104`, `111`, `112`

## Scope (9/17)
- `src/managed-owner.ts` → `managed_owner.at`
- `src/control-spawn.ts` → `control_spawn.at`
- `src/linux-scope-selector.ts` → `linux_scope_selector.at`
- `src/linux-execve.ts` → `linux_execve.at`
- `src/output.ts` → `output.at`
- `src/runner-protocol.ts` → `runner_protocol.at`
- `src/shell-activity.ts` → `shell_activity.at`
- `src/terminal.ts` → `terminal.at`
- `src/windows-inspector.ts` → `windows_inspector.at`

## Verification Contract
- `tools/dsh/verify.py check-source 256`
- `tools/dsh/verify.py compare 256` (Slice-1 upstream specs)
- `python -B -m unittest tests.test_dsh_256_subprocess_local_s1 -v` (4/4 OK, 5/5 logic mutations killed)
- Independent read-only review (`VERDICT: PASS`, 0 blockers)
