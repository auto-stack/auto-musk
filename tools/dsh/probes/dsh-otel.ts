// Behavioral trace probe for PLAN-250 (`@deepseek-ai/dsh-otel`).
import { Context } from './rc/vendor/cordis/src/index.ts'
import OTel from './rc/packages/telemetry/otel/src/index.ts'
import { SESSION_LOG_MAX_REQUEST_BYTES, resolveSessionLogLimits } from './rc/packages/telemetry/otel/src/session-log.ts'
import { logTransportOptions } from './rc/packages/telemetry/otel/src/transport.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function main(): Promise<void> {
  // Case 1: session log limits validation
  const defLimit = resolveSessionLogLimits({})
  const customLimit = resolveSessionLogLimits({ maxRequestBytes: 2048, processor: { maxQueueSize: 10, maxExportBatchSize: 5 } })
  let zeroRejected = false
  try { resolveSessionLogLimits({ maxRequestBytes: 0 }) } catch (e) { zeroRejected = String(e).includes('between 1 and 4000000') }
  let overMaxRejected = false
  try { resolveSessionLogLimits({ maxRequestBytes: SESSION_LOG_MAX_REQUEST_BYTES + 1 }) } catch (e) { overMaxRejected = String(e).includes('between 1 and 4000000') }
  let batchExceedsQueue = false
  try { resolveSessionLogLimits({ processor: { maxQueueSize: 2, maxExportBatchSize: 3 } }) } catch (e) { batchExceedsQueue = String(e).includes('must not exceed maxQueueSize') }
  let badProcField = false
  try { resolveSessionLogLimits({ processor: { exportTimeoutMillis: 0 } }) } catch (e) { badProcField = String(e).includes('processor.exportTimeoutMillis') }

  emit('case_1_limits_and_transport', 1, 'limits', {
    maxConst: SESSION_LOG_MAX_REQUEST_BYTES,
    defLimit,
    customLimit,
    zeroRejected,
    overMaxRejected,
    batchExceedsQueue,
    badProcField,
  })

  const tOpts = logTransportOptions({
    url: 'http://collector.test/v1/logs',
    userAgent: 'dsh-test/1',
    headers: { 'x-custom': 'yes' },
  })
  const resolvedHdrs = await tOpts.headers()
  emit('case_1_limits_and_transport', 2, 'transport_options', {
    url: tOpts.url,
    userAgent: tOpts.userAgent,
    contentType: resolvedHdrs['Content-Type'],
    xCustom: resolvedHdrs['x-custom'],
  })
  console.log('CASE_PASS|case_1_limits_and_transport')

  // Case 2: OTel Cordis service mounting & independent reporters
  const ctx = new Context()
  await ctx.plugin(OTel)
  const mounted = ctx.get('otel') !== undefined
  const failures: string[] = []
  const ev = ctx.otel.createEventReporter({
    exporter: { url: 'http://127.0.0.1:1/v1/logs', timeoutMillis: 200 },
    resourceAttributes: { 'service.name': 'probe' },
    scope: { name: 'probe-ev' },
    processor: { scheduledDelayMillis: 60000 },
    onFailure: (msg) => { failures.push(msg) },
  })
  ev.emit({ eventName: 'ui.ping', body: 'ping', timestamp: 1700000000000 })
  await ev.shutdown(AbortSignal.abort())

  emit('case_2_service_and_channels', 1, 'service_mount', {
    mounted,
  })
  emit('case_2_service_and_channels', 2, 'event_abort_shutdown', {
    sawFailure: failures.includes('Product telemetry export failed'),
  })
  await ctx.fiber.dispose()
  console.log('CASE_PASS|case_2_service_and_channels')

  // Case 3: session log oversized record rejection + queue full
  const slFailures: string[] = []
  const sl = new (await import('./rc/packages/telemetry/otel/src/session-log.ts')).SessionLogReporter({
    exporter: { url: 'http://127.0.0.1:1/v1/logs', timeoutMillis: 200 },
    maxRequestBytes: 256,
    scope: { name: 'probe-sl' },
    resourceAttributes: {},
    processor: { maxQueueSize: 1, maxExportBatchSize: 1, scheduledDelayMillis: 60000 },
    onFailure: (msg) => { slFailures.push(msg) },
  })
  sl.reportSessionLog({
    sessionId: 'sess-1' as never,
    event: { seq: 0, time: 1700000000000, type: 'message', data: 'x'.repeat(500) } as never,
  })
  const rejectedOversized = slFailures.includes('Session log record rejected; content was not truncated')
  sl.stopPending()
  await sl.shutdown()

  emit('case_3_session_log_guards', 1, 'oversized_rejected', {
    rejectedOversized,
  })
  emit('case_3_session_log_guards', 2, 'stopped_clean', {
    afterDisposeUnmounted: ctx.get('otel') === undefined,
  })
  console.log('CASE_PASS|case_3_session_log_guards')
}

await main()
console.log('ALL_SPEC_PASS|3')
