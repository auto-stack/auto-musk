# PLAN-253 — `@deepseek-ai/dsh-mcp-client` Slice 2/2 (13/13 Complete Closure)

- **Status**: In Progress (`plan-253-dev`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-mcp-client` (Slice 2/2; closes 13/13)
- **Depends On**: `027`, `082`, `dsh-timeout`, `dsh-scope`, `dsh-attachment`, `dsh-tools`, `dsh-util-values`, `252`

## Scope
Port final 4/13 source files:
- `src/tools.ts` → `packages/mcp/mcp-client/src/tools.at`
- `src/probe.ts` → `packages/mcp/mcp-client/src/probe.at`
- `src/connection.ts` → `packages/mcp/mcp-client/src/connection.at`
- `src/index.ts` → `packages/mcp/mcp-client/src/index.at`

## Verification Contract
- `tools/dsh/verify.py check-source 253`
- `tools/dsh/verify.py compare 253` (upstream Vitest: `tool-definition.spec.ts`, `probe.spec.ts`, `apply.spec.ts`, `mcp-client.spec.ts`)
- `python -B -m unittest tests.test_dsh_253_mcp_client -v` (4/4 OK, 5/5 mutations killed)
- Independent read-only review (`VERDICT: PASS`, 0 blockers)
