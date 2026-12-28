// Behavioral trace probe for PLAN-161 (`@deepseek-ai/dsh-session-telemetry`).
import { Context } from '@deepseek-ai/cordis'
import { createToolResultMessage, createUserMessage, ToolCallId } from '@deepseek-ai/dsh-llm'
import SessionStore, { SessionId, SessionSeq } from '@deepseek-ai/dsh-session'
import type { Agent } from '@deepseek-ai/dsh-agent'
import {
  SessionTelemetryCoordinator,
  type SessionTelemetryRecord,
  type SessionTelemetrySink,
} from '@deepseek-ai/dsh-session-telemetry'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function normRecord(rec: SessionTelemetryRecord) {
  return {
    channel: rec.channel,
    severity: rec.severity,
    attributes: rec.attributes,
    hasSourceEvent: rec.sourceEvent !== undefined,
    body: rec.body,
  }
}

class ProbeBackend implements SessionTelemetrySink {
  records: SessionTelemetryRecord[] = []
  flushCount = 0
  shutdownCount = 0
  rejectSeq: number | undefined
  emit(record: SessionTelemetryRecord): void {
    if (this.rejectSeq !== undefined && record.attributes['event.seq'] === this.rejectSeq) {
      throw new Error(`reject seq ${this.rejectSeq}`)
    }
    this.records.push(record)
  }
  flush(): void {
    this.flushCount += 1
  }
  async shutdown(): Promise<void> {
    this.shutdownCount += 1
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_live_severity_clone_and_ops'
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  const backend = new ProbeBackend()
  const warnings: string[] = []
  ctx.logger.warn = (msg: string) => { warnings.push(msg) }
  const fiber = await ctx.plugin({
    name: 'probe-telemetry',
    inject: ['sessions'],
    apply: (inner: Context) => void new SessionTelemetryCoordinator(inner, backend),
  })
  const session = ctx.sessions.create(SessionId('s-live'), { meta: { cwd: '/repo' } })
  const userMsg = createUserMessage({ content: [{ type: 'text', text: 'hello' }], source: { kind: 'user' } })
  session.append('user/message', userMsg, { surfaceOp: 'append' })
  // Mutating original payload must not affect captured clone
  const errTool = createToolResultMessage({
    callId: ToolCallId('tc-1'),
    content: [{ type: 'text', text: 'boom' }],
    isError: true,
  })
  session.append('tool/result', { turn: 1, step: 1, message: errTool }, { surfaceOp: 'append' })
  session.append('turn/end', { turn: 1, reason: { kind: 'error', error: { message: 'failed', code: 'UNKNOWN' } } })
  await ctx.sessions.flush(session)
  const agent = { id: 'agent-1', session } as Agent
  ctx.emit('agent/error', { agent, turn: 1, step: 1, error: new TypeError('bad arg') })
  ctx.emit('agent/error', { agent, turn: 1, step: 2, error: 'plain failure' })
  await fiber.dispose()

  const ledger = backend.records.filter(r => r.channel === 'ledger').map(r => ({
    severity: r.severity,
    eventType: r.attributes['event.type'],
    seq: r.attributes['event.seq'],
    cwd: r.attributes['session.cwd'],
    formatVersion: r.attributes['session.format_version'],
  }))
  const ops = backend.records.filter(r => r.channel === 'ops').map(normRecord)
  emit(cid, 1, 'ledger_records', {
    ledger,
    flushCount: backend.flushCount,
    shutdownCount: backend.shutdownCount,
  })
  emit(cid, 2, 'ops_records', {
    ops,
    warningCount: warnings.length,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_on_demand_history_and_containment'
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  const backend = new ProbeBackend()
  backend.rejectSeq = 1
  const warnings: string[] = []
  ctx.logger.warn = (msg: string) => { warnings.push(msg) }
  const parent = ctx.sessions.create(SessionId('p-1'))
  parent.append('turn/start', { turn: 1 })
  parent.append('step/start', { turn: 1, step: 1 })
  parent.append('step/end', { turn: 1, step: 1 })
  parent.append('turn/end', { turn: 1, reason: { kind: 'completed' } })
  const child = ctx.sessions.fork(parent, undefined, SessionId('c-1'))
  child.append('turn/start', { turn: 2 })
  child.append('turn/end', { turn: 2, reason: { kind: 'completed' } })

  const coord = new SessionTelemetryCoordinator(ctx, backend, { capture: 'on-demand', includeHistory: true })
  const beforeCapture = backend.records.length
  coord.captureSession(child, SessionSeq(3))
  const afterBounded = backend.records.map(r => r.attributes['event.seq'])
  const seedLength = backend.records[0]?.attributes['session.seed_length']
  const parentId = backend.records[0]?.attributes['session.parent_id']
  await ctx.sessions.flush(child)

  emit(cid, 1, 'on_demand_bounded', {
    beforeCapture,
    afterBounded,
    seedLength,
    parentId,
    warningCount: warnings.length,
  })
  emit(cid, 2, 'no_flush_hint', {
    flushCount: backend.flushCount,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_waterfall_redact_and_fail_closed'
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  const backend = new ProbeBackend()
  const warnings: string[] = []
  ctx.logger.warn = (msg: string) => { warnings.push(msg) }
  const order: string[] = []
  ctx.on('session-telemetry/record', (record, next) => {
    order.push('outer-before')
    const res = next()
    order.push('outer-after')
    if (res.attributes['event.type'] === 'step/start') throw new Error('redact boom')
    return { ...res, body: { scrubbed: true } }
  })
  ctx.on('session-telemetry/record', (_record, next) => {
    order.push('inner')
    return next()
  })
  const fiber = await ctx.plugin({
    name: 'probe-redact',
    inject: ['sessions'],
    apply: (inner: Context) => void new SessionTelemetryCoordinator(inner, backend),
  })
  const s = ctx.sessions.create(SessionId('s-red'))
  s.append('turn/start', { turn: 1 })
  s.append('step/start', { turn: 1, step: 1 })
  const logBody = s.snapshotEvents()[0]!.data
  await fiber.dispose()

  emit(cid, 1, 'waterfall_order_and_bodies', {
    order,
    capturedTypes: backend.records.map(r => r.channel === 'ledger' ? r.attributes['event.type'] : r.attributes['telemetry.op']),
    capturedBodies: backend.records.map(r => r.body),
  })
  emit(cid, 2, 'log_untouched_and_warning', {
    logBody,
    warningCount: warnings.length,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  console.log('ALL_SPEC_PASS|3')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
