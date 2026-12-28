// Type-check probe for PLAN-161 (`@deepseek-ai/dsh-session-telemetry` coordinator re-exports).
import type {
  SessionTelemetryCapture,
  SessionTelemetryCaptureOptions,
  SessionTelemetryCoordinator,
} from '@deepseek-ai/dsh-session-telemetry'

export type CheckCoordinatorTypes = [
  SessionTelemetryCapture,
  SessionTelemetryCaptureOptions,
  SessionTelemetryCoordinator,
]
