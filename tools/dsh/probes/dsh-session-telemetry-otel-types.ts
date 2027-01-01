// Type-only verification probe for PLAN-260 (`@deepseek-ai/dsh-session-telemetry-otel`).
import OpenTelemetrySessionBackend, {
  SessionTelemetryMode,
  DEFAULT_TELEMETRY_MODE,
  DEFAULT_SHUTDOWN_TIMEOUT_MILLIS,
  Config,
  type Config as OtelTelemetryConfig,
} from './rc/packages/session/session-telemetry-otel/src/index.ts'

export type CheckOtelTelemetryTypes = [OtelTelemetryConfig]
export {
  OpenTelemetrySessionBackend,
  SessionTelemetryMode,
  DEFAULT_TELEMETRY_MODE,
  DEFAULT_SHUTDOWN_TIMEOUT_MILLIS,
  Config,
}
