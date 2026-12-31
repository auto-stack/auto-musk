# PLAN-250 — `@deepseek-ai/dsh-otel` (5/5 Complete Closure, `packages/telemetry/*` 100%)

- **Status**: Done (Archived, Round-2 `VERDICT: PASS`)
- **Upstream Commit**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-otel`
- **Depends On**: `PLAN-027` (`@deepseek-ai/cordis`)

## Scope
Port all 5 source files of `@deepseek-ai/dsh-otel`:
- `src/transport.ts` → `packages/telemetry/otel/src/transport.at`
- `src/event-transport.ts` → `packages/telemetry/otel/src/event_transport.at`
- `src/event-log.ts` → `packages/telemetry/otel/src/event_log.at`
- `src/session-log.ts` → `packages/telemetry/otel/src/session_log.at`
- `src/index.ts` → `packages/telemetry/otel/src/index.at`

## Verification Results
- `tools/dsh/verify.py check-source 250`: PASS (`manifests=397 vendor=9 symbols=19`)
- `tools/dsh/verify.py compare 250`: PASS (`vitest=34/34 auto_cases=3 traces=6 bin_sha256=0d1a73678bb11842`)
- `python -B -m unittest tests.test_dsh_250_otel -v`: `4/4 OK` (`877.896s`, 5/5 mutations killed)
- Independent read-only review: Round-2 `VERDICT: PASS` (`8def3f3`, 0 blockers)
