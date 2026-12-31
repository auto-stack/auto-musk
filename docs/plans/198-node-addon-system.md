# PLAN-198 — `@deepseek-ai/node-addon-system` (2/2 TS Entry Closure)

- **Status**: In Progress (`plan-198-dev`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/node-addon-system` (BSD-3-Clause, `upstream/licenses/node-addon-system-LICENSE`)
- **Depends On**: none (unblocks `PLAN-199` `@deepseek-ai/dsh-sandbox-local`)

## Scope
Port both TypeScript entry files from `native/system/packages/entry/src/`:
- `src/index.ts` (`landlock-run`) → `packages/native/node-addon-system/src/index.at`
- `src/flock.ts` (`flock`) → `packages/native/node-addon-system/src/flock.at`

## Verification Contract
- `tools/dsh/verify.py check-source 198`
- `tools/dsh/verify.py compare 198` (`upstream_spec_rel=""`, upstream uses `node --test`, dual-side TS/Auto probe)
- `python -B -m unittest tests.test_dsh_198_node_addon_system -v` (4/4 OK, 5/5 mutations killed)
- Independent read-only review (`VERDICT: PASS`, 0 blockers)
