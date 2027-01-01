# PLAN-260: `@deepseek-ai/dsh-session-telemetry-otel`

- **Status**: Completed (archived)
- **Upstream Anchor**: `9c2670d3bce5275e0d1610272958121af87787bb` (`dsh-v0.2.2-rc.5`)
- **Package**: `@deepseek-ai/dsh-session-telemetry-otel` (1/1 closure, `bundle/base` dependency)
- **Depends On**: `022`, `027`, `046`, `052`, `161`, `250`, `dsh-anonymous-user-id`
- **Source**: `packages/session/session-telemetry-otel/src/index.ts` (`1e5dc258b84dbaa625c4ffeb912a1712211489be`)
- **Specs**:
  - `packages/session/session-telemetry-otel/tests/otel.spec.ts` (`0d152bc089d8e7177e3def722379f0a843a57b90`)
  - `packages/session/session-telemetry-otel/tests/egress.spec.ts` (`5dea6f9473fea2f3fde92b0644cbd099d2bf5ec9`)

## Scope
- Pure Auto port of `SessionTelemetryMode`, `DEFAULT_TELEMETRY_MODE`, `Config`, `DEFAULT_SHUTDOWN_TIMEOUT_MILLIS`, `is_feedback`, `resolve_mode`, `sharing_status_for`, `severity_number_for`, and `OpenTelemetrySessionBackend` (`otel_session_backend_create`).
