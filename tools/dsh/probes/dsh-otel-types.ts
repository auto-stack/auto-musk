// Type-check probe for PLAN-250 (`@deepseek-ai/dsh-otel`).
import OTel from './rc/packages/telemetry/otel/src/index.ts'
import type {
  EventLogOptions,
  EventLogReporter,
  LogExporterOptions,
  OTelEventRecord,
  OTelEventScalar,
  SessionLogOptions,
  SessionLogProcessorOptions,
  SessionLogRecord,
  SessionLogReporter,
} from './rc/packages/telemetry/otel/src/index.ts'
import { SESSION_LOG_MAX_REQUEST_BYTES, resolveSessionLogLimits } from './rc/packages/telemetry/otel/src/session-log.ts'
import { createLogExporter, createLogExporterMetrics, logTransportOptions } from './rc/packages/telemetry/otel/src/transport.ts'
import { createEventLogExporter } from './rc/packages/telemetry/otel/src/event-transport.ts'

export type _Svc = typeof OTel
export type _Max = typeof SESSION_LOG_MAX_REQUEST_BYTES
export type _Types = [
  EventLogOptions,
  EventLogReporter,
  LogExporterOptions,
  OTelEventRecord,
  OTelEventScalar,
  SessionLogOptions,
  SessionLogProcessorOptions,
  SessionLogRecord,
  SessionLogReporter,
]
export type _Fns = [
  typeof resolveSessionLogLimits,
  typeof createLogExporter,
  typeof createLogExporterMetrics,
  typeof logTransportOptions,
  typeof createEventLogExporter,
]
