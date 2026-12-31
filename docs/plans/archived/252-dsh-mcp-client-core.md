# PLAN-252 — `@deepseek-ai/dsh-mcp-client` Slice 1/2 (9/13 Core Files)

- **Status**: Done (Archived, `VERDICT: PASS`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-mcp-client` (Slice 1/2; remaining 4 files in `PLAN-253`)
- **Depends On**: `027`, `082` (`dsh-subprocess`), `dsh-timeout`

## Scope
Port 9/13 core files:
- `src/types.ts` → `packages/mcp/mcp-client/src/types.at`
- `src/diagnostic.ts` → `packages/mcp/mcp-client/src/diagnostic.at`
- `src/deadline.ts` → `packages/mcp/mcp-client/src/deadline.at`
- `src/templates.ts` → `packages/mcp/mcp-client/src/templates.at`
- `src/server-context.ts` → `packages/mcp/mcp-client/src/server_context.at`
- `src/credentials.ts` → `packages/mcp/mcp-client/src/credentials.at`
- `src/status.ts` → `packages/mcp/mcp-client/src/status.at`
- `src/transport.ts` → `packages/mcp/mcp-client/src/transport.at`
- `src/generation.ts` → `packages/mcp/mcp-client/src/generation.at`

Deferred to `PLAN-253`:
- `src/tools.ts`, `src/probe.ts`, `src/connection.ts`, `src/index.ts`

## Verification Results
- `tools/dsh/verify.py check-source 252`: PASS (`manifests=397 vendor=9 symbols=28`)
- `tools/dsh/verify.py compare 252`: PASS (`vitest=44/44 auto_cases=3 traces=6 bin_sha256=e14483aa952aad41`)
- `python -B -m unittest tests.test_dsh_252_mcp_client_core -v`: `4/4 OK` (`858.671s`, 5/5 mutations killed)
- Independent read-only review: `VERDICT: PASS` (`4387f55`, 0 blockers)
