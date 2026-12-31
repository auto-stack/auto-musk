# PLAN-253 — `@deepseek-ai/dsh-mcp-client` Slice 2/2 (13/13 Complete Closure)

- **Status**: Done (Archived, `VERDICT: PASS`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-mcp-client` (Slice 2/2; closes 13/13)
- **Depends On**: `022`, `027`, `036`, `043`, `057`, `058`, `073`, `082`, `252`

## Scope
Port final 4/13 source files:
- `src/tools.ts` → `packages/mcp/mcp-client/src/tools.at`
- `src/probe.ts` → `packages/mcp/mcp-client/src/probe.at`
- `src/connection.ts` → `packages/mcp/mcp-client/src/connection.at`
- `src/index.ts` → `packages/mcp/mcp-client/src/index.at`

## Verification Results
- `tools/dsh/verify.py check-source 253`: PASS (`manifests=397 vendor=9 symbols=22`)
- `tools/dsh/verify.py compare 253`: PASS (`vitest=100/100 auto_cases=3 traces=6 bin_sha256=6b8f799ff140607e`)
- `python -B -m unittest tests.test_dsh_253_mcp_client -v`: `4/4 OK` (`1096.909s`, 5/5 mutations killed)
- Independent read-only review: `VERDICT: PASS` (`dce8308`, 0 blockers)
