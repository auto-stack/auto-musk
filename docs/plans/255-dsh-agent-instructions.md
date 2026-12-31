# PLAN-255 — `@deepseek-ai/dsh-agent-instructions` (6/6 Closure)

- **Status**: In Progress (`plan-255-dev`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-agent-instructions` (6/6 source closure)
- **Depends On**: `022`, `027`, `035`, `036`, `046`, `047`, `048`, `050`, `051`, `052`, `055`, `056`, `057`, `058`, `066`, `069`

## Scope
- `src/config.ts` → `packages/context/agent-instructions/src/config.at`
- `src/digest.ts` → `packages/context/agent-instructions/src/digest.at` (pure-Auto FIPS 180-4 SHA-1)
- `src/render.ts` → `packages/context/agent-instructions/src/render.at`
- `src/files.ts` → `packages/context/agent-instructions/src/files.at`
- `src/state.ts` → `packages/context/agent-instructions/src/state.at`
- `src/index.ts` → `packages/context/agent-instructions/src/index.at`

## Verification Contract
- `tools/dsh/verify.py check-source 255`
- `tools/dsh/verify.py compare 255` (upstream Vitest: `agent-instructions.spec.ts`)
- `python -B -m unittest tests.test_dsh_255_agent_instructions -v` (4/4 OK, 5/5 logic mutations killed)
- Independent read-only review (`VERDICT: PASS`, 0 blockers)
