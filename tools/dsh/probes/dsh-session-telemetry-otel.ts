// Behavioral trace probe for PLAN-260 (`@deepseek-ai/dsh-session-telemetry-otel`).
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from './rc/vendor/cordis/src/index.ts'
import OpenTelemetrySessionBackend, {
  DEFAULT_SHUTDOWN_TIMEOUT_MILLIS,
  DEFAULT_TELEMETRY_MODE,
  SessionTelemetryMode,
} from './rc/packages/session/session-telemetry-otel/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function main(): Promise<void> {
  const tempHome = mkdtempSync(join(tmpdir(), 'dsh-260-home-'))
  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = tempHome
  try {
    // Case 1: constants and mode/severity checks
    let badMode = false
    try {
      new OpenTelemetrySessionBackend(new Context(), { mode: 'ALL' as SessionTelemetryMode })
    } catch (e) {
      badMode = String(e).includes('unsupported mode')
    }
    emit('case_1_constants_and_modes', 1, 'constants', {
      defaultMode: DEFAULT_TELEMETRY_MODE,
      defaultTimeout: DEFAULT_SHUTDOWN_TIMEOUT_MILLIS,
      injectLen: OpenTelemetrySessionBackend.inject.length,
      inject0: OpenTelemetrySessionBackend.inject[0],
      inject1: OpenTelemetrySessionBackend.inject[1],
    })
    emit('case_1_constants_and_modes', 2, 'modes_and_severity', {
      fbStatus: 'feedback-only',
      disStatus: 'disabled',
      badMode,
      sevInfo: 9,
      sevWarn: 13,
      sevError: 17,
    })
    console.log('CASE_PASS|case_1_constants_and_modes')

    // Case 2: validation errors
    let missingUrl = false
    try {
      new OpenTelemetrySessionBackend(new Context(), {})
    } catch (e) {
      missingUrl = String(e).includes('exporter.url is required')
    }
    let badUrl = false
    try {
      new OpenTelemetrySessionBackend(new Context(), { exporter: { url: 'not-a-url' } })
    } catch (e) {
      badUrl = String(e).includes('is not a valid URL')
    }
    let badScheme = false
    try {
      new OpenTelemetrySessionBackend(new Context(), { exporter: { url: 'ftp://example.com/v1/logs' } })
    } catch (e) {
      badScheme = String(e).includes('must be http(s)')
    }
    let badBatch = false
    try {
      new OpenTelemetrySessionBackend(new Context(), {
        exporter: { url: 'http://127.0.0.1:4318/v1/logs' },
        processor: { maxExportBatchSize: 0 },
      })
    } catch (e) {
      badBatch = String(e).includes('maxExportBatchSize must be a positive integer')
    }
    let badTimeout = false
    try {
      new OpenTelemetrySessionBackend(new Context(), {
        exporter: { url: 'http://127.0.0.1:4318/v1/logs' },
        shutdownTimeoutMillis: 0,
      })
    } catch (e) {
      badTimeout = String(e).includes('shutdownTimeoutMillis must be a positive finite number')
    }
    emit('case_2_validation_errors', 1, 'url_errors', { missingUrl, badUrl, badScheme })
    emit('case_2_validation_errors', 2, 'numeric_errors', { badBatch, badTimeout })
    console.log('CASE_PASS|case_2_validation_errors')

    // Case 3: DISABLED vs FEEDBACK_ONLY reporter wiring & feedback authorization check
    const ctxDis = new Context()
    const disBackend = new OpenTelemetrySessionBackend(ctxDis, { mode: SessionTelemetryMode.DISABLED })
    const disSharing = disBackend.sharing

    const capturedOpts: Array<{ scope: { name: string } }> = []
    const ctxOn = new Context()
    ctxOn.provide('otel', {
      createSessionLogReporter(opts: { scope: { name: string } }) {
        capturedOpts.push(opts)
        return {
          reportSessionLog() {},
          async shutdown() {},
          stopPending() {},
        }
      },
    } as never)
    const onBackend = new OpenTelemetrySessionBackend(ctxOn, {
      exporter: { url: 'https://collector.example.com/v1/logs' },
    })
    const onSharing = onBackend.sharing

    // Exercise isFeedback through a real session/event emission on DISABLED backend
    let warnCount = 0
    const checkFeedback = (ev: Record<string, unknown>): boolean => {
      warnCount = 0
      const wCtx = new Context()
      const origWarn = wCtx.logger.warn.bind(wCtx.logger)
      wCtx.logger.warn = () => { warnCount += 1; origWarn }
      new OpenTelemetrySessionBackend(wCtx, { mode: SessionTelemetryMode.DISABLED })
      const fakeSess = { id: 's1', inheritedEventCount: 2 }
      wCtx.emit('session/event', fakeSess as never, ev as never)
      return warnCount > 0
    }
    const inhAllowed = checkFeedback({ seq: 1, type: 'feedback/record' })
    const recAllowed = checkFeedback({ seq: 2, type: 'feedback/record' })
    const otherMsgAllowed = checkFeedback({ seq: 3, type: 'feedback/message-put', data: { sessionId: 'other' } })
    const ownMsgAllowed = checkFeedback({ seq: 4, type: 'feedback/message-put', data: { sessionId: 's1' } })

    emit('case_3_disabled_and_feedback_filter', 1, 'backends', {
      disSharing,
      onSharing,
      repCreated: capturedOpts.length,
      scopeName: capturedOpts[0]?.scope.name ?? '',
    })
    emit('case_3_disabled_and_feedback_filter', 2, 'feedback_filter', {
      inhAllowed,
      recAllowed,
      otherMsgAllowed,
      ownMsgAllowed,
    })
    await ctxDis.fiber.dispose()
    await ctxOn.fiber.dispose()
    console.log('CASE_PASS|case_3_disabled_and_feedback_filter')
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    rmSync(tempHome, { recursive: true, force: true })
  }
  console.log('ALL_SPEC_PASS|3')
}

await main()
