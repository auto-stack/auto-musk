# PLAN-254 — `@deepseek-ai/dsh-mcp-manager` (2/2 Closure, `packages/mcp/*` 100%)

- **Status**: In Progress (`plan-254-dev`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-mcp-manager` (closes `packages/mcp/*` 100%)
- **Depends On**: `022`, `027`, `036`, `043`, `044`, `252`, `253`

## Scope
- `src/types.ts` → `packages/mcp/mcp-manager/src/types.at`
- `src/index.ts` → `packages/mcp/mcp-manager/src/index.at`

## Verification Contract
- `tools/dsh/verify.py check-source 254`
- `tools/dsh/verify.py compare 254` (upstream Vitest: `composition.spec.ts`, `manager.spec.ts`)
- `python -B -m unittest tests.test_dsh_254_mcp_manager -v` (4/4 OK, 5/5 mutations killed)
- Independent read-only review (`VERDICT: PASS`, 0 blockers)
