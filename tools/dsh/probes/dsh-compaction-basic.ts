import { Context } from '@deepseek-ai/cordis'
import { BasicCompactionEngine } from '@deepseek-ai/dsh-compaction-basic'
import {
  assertNoActiveCompaction,
  compactSurfaceRegion,
  selectCompactableRange,
} from './rc/packages/compaction/compaction-basic/src/region.ts'
import { toolPairingBalancedBefore } from '@deepseek-ai/dsh-compaction'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { SessionSeq } from '@deepseek-ai/dsh-session'

function emitTrace(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ case: caseId, step, op, ...fields }))
}

function makeFakeSession(initialEvents: any[], surfaceNodes: number[], reqHeader?: any) {
  const events: any[] = initialEvents.map((e, i) => ({ ...e, seq: SessionSeq(i) }))
  let nodes = surfaceNodes.map((n) => SessionSeq(n))
  let replaceGeneration = 0
  const appended: Array<{ type: string; data: any; opts?: any }> = []
  let header = reqHeader
  const session: any = {
    get seq() { return events.length },
    surface: {
      get nodes() { return nodes },
      get replaceGeneration() { return replaceGeneration },
    },
    eventAt(seq: number) { return events[seq] },
    requestHeader() { return header },
    toolHistory() { return [] },
    deriveEventMessage(ev: any) {
      if (!ev || !ev.data) return null
      if (ev.type === 'system/message') return ev.data
      if (ev.type === 'user/message') return ev.data
      if (ev.type === 'assistant/message') return ev.data.message ?? ev.data
      return null
    },
    append(type: string, data: any, opts?: any) {
      const seq = SessionSeq(events.length)
      const ev = { type, data, seq }
      events.push(ev)
      appended.push({ type, data, opts })
      if (opts && opts.surfaceOp && opts.surfaceOp.op === 'replace') {
        const sIdx = nodes.indexOf(opts.surfaceOp.startSeq)
        const eIdx = nodes.indexOf(opts.surfaceOp.endSeq)
        if (sIdx >= 0 && eIdx >= sIdx) {
          nodes = [...nodes.slice(0, sIdx), seq, ...nodes.slice(eIdx + 1)]
          replaceGeneration += 1
        }
      }
      return ev
    },
    __appended: appended,
    __setHeader(h: any) { header = h },
    __events: events,
    __setNodes(ns: number[]) { nodes = ns.map((n) => SessionSeq(n)) },
  }
  return session
}

function makeMeter(tokenMap: Record<number, number>, estimate = 10) {
  return {
    measure(session: any) {
      const nodes = session.surface.nodes.map((seq: number) => ({
        seq,
        tokens: tokenMap[seq] ?? 10,
        heuristicTokens: tokenMap[seq] ?? 10,
      }))
      const totalTokens = nodes.reduce((a: number, b: any) => a + b.tokens, 0)
      return { nodes, totalTokens }
    },
    estimateMessage() { return estimate },
  }
}

async function case1SelectCompactableRange() {
  const c = 'case_1_select_compactable_range'
  // System head at seq 0, user(1), assistant+toolCall(2), toolResult(3), user(4), assistant(5)
  const events = [
    { type: 'system/message', data: { role: 'system', content: [{ type: 'text', text: 'sys' }] } },
    { type: 'user/message', data: createUserMessage({ content: [{ type: 'text', text: 'u1' }] }) },
    { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'tool-call', id: 'c1', name: 't', input: {} }] } } },
    { type: 'tool/result', data: { role: 'tool', content: [{ type: 'text', text: 'r1' }] } },
    { type: 'user/message', data: createUserMessage({ content: [{ type: 'text', text: 'u2' }] }) },
    { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'a2' }] } } },
  ]
  const session = makeFakeSession(events, [0, 1, 2, 3, 4, 5])
  const meter = makeMeter({ 0: 5, 1: 40, 2: 40, 3: 40, 4: 10, 5: 10 })
  // Retain 30 -> keep idx 3,4,5 (tokens 40+10+10=60), unbalanced before 3 so moves back to idx 2 -> compact [1,1]
  const meas = meter.measure(session)
  const r1 = selectCompactableRange(session, meas, 30)
  // Retain 20 -> keep idx 4,5 (10+10=20), balanced before 4 -> compact [1,3]
  const r2 = selectCompactableRange(session, meas, 20)
  // Retain 200 -> keep all -> null
  const r3 = selectCompactableRange(session, meas, 200)
  // Empty surface -> null
  const emptySess = makeFakeSession([], [])
  const r4 = selectCompactableRange(emptySess, meter.measure(emptySess), 0)
  emitTrace(c, 1, 'select_ranges', {
    r1: r1 ? [r1.start, r1.end] : null,
    r2: r2 ? [r2.start, r2.end] : null,
    r3: r3,
    r4: r4,
    balBefore3: toolPairingBalancedBefore(session, SessionSeq(3)),
  })

  // Surface mismatch throws
  let mismatchMsg = ''
  try {
    selectCompactableRange(session, { nodes: [{ seq: SessionSeq(99), tokens: 1, heuristicTokens: 1 }], totalTokens: 1 }, 0)
  } catch (e: any) {
    mismatchMsg = String(e.message ?? e)
  }
  emitTrace(c, 2, 'select_mismatch', { err: mismatchMsg.includes('does not match') })
  console.log(`CASE_PASS|${c}`)
}

async function case2CompactSurfaceRegionAndLock() {
  const c = 'case_2_compact_surface_region_and_lock'
  const events = [
    { type: 'system/message', data: { role: 'system', content: [{ type: 'text', text: 'sys' }] } },
    { type: 'turn/start', data: { turn: 1 } },
    { type: 'user/message', data: createUserMessage({ content: [{ type: 'text', text: 'u1' }] }) },
    { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'a1' }] } } },
  ]
  const session = makeFakeSession(events, [0, 2, 3])
  const meter = makeMeter({ 0: 5, 2: 50, 3: 50 }, 15)
  const deps = {
    meter,
    async summarize() {
      return {
        summary: [{ type: 'text' as const, text: 'short summary' }],
        rawOutput: [{ type: 'text' as const, text: 'short summary' }],
        llmStreamCall: true as const,
        provider: 'p1',
        model: 'm1',
        maxTokens: 256,
      }
    },
    recover() { return false },
  }
  const agent: any = { session, options: { provider: 'p1', model: 'm1' } }
  const res = await compactSurfaceRegion(
    deps,
    session,
    SessionSeq(2),
    SessionSeq(3),
    agent,
    { owner: 'current-turn', stability: 'whole-surface' },
  )
  emitTrace(c, 1, 'region_commit', {
    hasUuid: typeof res.compactionId === 'string' && res.compactionId.length === 36,
    shadowedCount: res.shadowedSeqs.length,
    shadowedTokens: res.shadowedTokenCount,
    range: [res.shadowedRange.start, res.shadowedRange.end],
    surfaceLen: session.surface.nodes.length,
    types: session.__appended.map((a: any) => a.type),
  })

  // Active lock check: unmatched compaction/start throws busy; later session/end-seed clears it
  const lockSess = makeFakeSession([
    { type: 'compaction/start', data: { compactionId: 'x', turn: 1 } },
  ], [])
  let busyCode = ''
  try {
    assertNoActiveCompaction(lockSess, 'probe')
  } catch (e: any) {
    busyCode = e.code ?? ''
  }
  lockSess.append('session/end-seed', {})
  let afterSeedOk = true
  try {
    assertNoActiveCompaction(lockSess, 'probe')
  } catch {
    afterSeedOk = false
  }
  emitTrace(c, 2, 'region_lock', { busyCode, afterSeedOk })
  console.log(`CASE_PASS|${c}`)
}

async function case3AutoListenersAndDedup() {
  const c = 'case_3_auto_listeners_and_dedup'
  const warns: string[] = []
  const infos: string[] = []
  const ctx = new Context()
  ;(ctx as any).logger = {
    warn(m: string) { warns.push(m) },
    info(m: string) { infos.push(m) },
  }
  ;(ctx as any).llm = {
    async resolveModelInfo() { return { defaultMaxTokens: 100 } }, // missing context -> TargetPressureConfigError
    stream() { throw new Error('unused') },
  }
  ;(ctx as any).tokenMeter = makeMeter({ 0: 5, 2: 50, 3: 50 }, 10)
  ;(ctx as any).sessions = { async flush() {} }

  const _engine = new BasicCompactionEngine(ctx, { auto: true })
  const session = makeFakeSession([
    { type: 'system/message', data: { role: 'system', content: [{ type: 'text', text: 'sys' }] } },
    { type: 'turn/start', data: { turn: 1 } },
    { type: 'user/message', data: createUserMessage({ content: [{ type: 'text', text: 'u1' }] }) },
    { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'a1' }] } } },
  ], [0, 2, 3], { config: { provider: 'p1', model: 'm1' } })
  const agent: any = { session, options: { provider: 'p1', model: 'm1' } }
  const ac = new AbortController()

  // Trigger pre-step twice -> warning deduped to 1
  const d1 = await (ctx as any).waterfall('agent/pre-step', { agent, signal: ac.signal }, async () => ({ kind: 'continue' }))
  const d2 = await (ctx as any).waterfall('agent/pre-step', { agent, signal: ac.signal }, async () => ({ kind: 'continue' }))
  emitTrace(c, 1, 'pre_step_dedup', {
    d1Kind: d1.kind,
    d2Kind: d2.kind,
    warnCount: warns.length,
    mentionsTarget: warns[0]?.includes('p1/m1') ?? false,
  })

  // Trigger agent/request model switch failure -> MODEL_SWITCH_COMPACTION_FAILED
  let reqErrCode = ''
  try {
    await (ctx as any).waterfall(
      'agent/request',
      { agent, signal: ac.signal },
      async () => ({ provider: 'p2', model: 'm2' }),
    )
  } catch (e: any) {
    reqErrCode = e.code ?? ''
  }
  emitTrace(c, 2, 'request_switch_err', { reqErrCode })
  console.log(`CASE_PASS|${c}`)
}

async function case4CompactIfNeededAndOverflow() {
  const c = 'case_4_compact_if_needed_and_overflow'
  let pruneCalls = 0
  const ctx = new Context()
  ;(ctx as any).logger = { warn() {}, info() {} }
  ;(ctx as any).llm = {
    async resolveModelInfo() { return { context: { contextWindow: 200 }, defaultMaxTokens: 20 } },
    stream() { throw new Error('unused') },
  }
  const meter = makeMeter({ 0: 5, 2: 80, 3: 80, 4: 10 }, 5)
  ;(ctx as any).tokenMeter = meter
  ;(ctx as any).sessions = { async flush() {} }
  ;(ctx as any).provide('toolResultPruner', {
    pruneSession() { pruneCalls += 1 },
  })

  const engine = new BasicCompactionEngine(ctx, {
    auto: true,
    thresholdRatio: 0.5,
    headroomTokens: 10,
    retainTokens: 10,
  })
  ;(engine as any).summarize = async () => ({
    summary: [{ type: 'text', text: 's' }],
    rawOutput: [{ type: 'text', text: 's' }],
    llmStreamCall: true,
    provider: 'p1',
    model: 'm1',
    maxTokens: 128,
  })

  const session = makeFakeSession([
    { type: 'system/message', data: { role: 'system', content: [{ type: 'text', text: 'sys' }] } },
    { type: 'turn/start', data: { turn: 1 } },
    { type: 'user/message', data: createUserMessage({ content: [{ type: 'text', text: 'u1' }] }) },
    { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'a1' }] } } },
    { type: 'user/message', data: createUserMessage({ content: [{ type: 'text', text: 'u2' }] }) },
  ], [0, 2, 3, 4], { config: { provider: 'p1', model: 'm1' } })
  const agent: any = { session, options: { provider: 'p1', model: 'm1' } }
  const ac = new AbortController()

  const pRes = await engine.compactIfNeeded(agent, 'pressure', ac.signal)
  emitTrace(c, 1, 'pressure_compact', {
    didCompact: pRes !== null,
    pruneCalls,
    shadowedCount: pRes?.shadowedSeqs.length ?? 0,
  })

  // Trigger overflow recovery via agent/request-error
  const ovRes = await (ctx as any).waterfall(
    'agent/request-error',
    { agent, failure: { code: 'CONTEXT_WINDOW_EXCEEDED' }, signal: ac.signal },
    async () => ({ kind: 'fail' }),
  )
  emitTrace(c, 2, 'overflow_retry', {
    kind: ovRes.kind,
    pruneCalls,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case5CompactNowManualAndErrors() {
  const c = 'case_5_compact_now_manual_and_errors'
  let flushMode: 'ok' | 'fail' = 'ok'
  const ctx = new Context()
  ;(ctx as any).logger = { warn() {}, info() {} }
  ;(ctx as any).llm = {
    async resolveModelInfo() { return { context: { contextWindow: 200 }, defaultMaxTokens: 20 } },
    stream() { throw new Error('unused') },
  }
  ;(ctx as any).tokenMeter = makeMeter({ 0: 5, 1: 60, 2: 60 }, 10)
  ;(ctx as any).sessions = {
    async flush() {
      if (flushMode === 'fail') throw new Error('disk full')
    },
  }

  const engine = new BasicCompactionEngine(ctx, { auto: false })
  ;(engine as any).summarize = async () => ({
    summary: [{ type: 'text', text: 'manual' }],
    rawOutput: [{ type: 'text', text: 'manual' }],
    llmStreamCall: true,
    provider: 'p1',
    model: 'm1',
    maxTokens: 128,
  })

  const makeAgent = (busy: boolean) => {
    const session = makeFakeSession([
      { type: 'system/message', data: { role: 'system', content: [{ type: 'text', text: 'sys' }] } },
      { type: 'user/message', data: createUserMessage({ content: [{ type: 'text', text: 'u1' }] }) },
      { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'a1' }] } } },
    ], [0, 1, 2], { config: { provider: 'p1', model: 'm1' } })
    return {
      session,
      options: { provider: 'p1', model: 'm1' },
      runMaintenance(fn: (s: AbortSignal) => Promise<any>) {
        if (busy) throw new Error('agent busy')
        return fn(new AbortController().signal)
      },
    }
  }

  const okRes = await engine.compactNow(makeAgent(false) as any, new AbortController().signal)
  let busyCode = ''
  try {
    await engine.compactNow(makeAgent(true) as any, new AbortController().signal)
  } catch (e: any) {
    busyCode = e.code ?? ''
  }
  emitTrace(c, 1, 'manual_ok_and_busy', {
    didCompact: okRes !== null,
    shadowedCount: okRes?.shadowedSeqs.length ?? 0,
    busyCode,
  })

  flushMode = 'fail'
  let persistCode = ''
  try {
    await engine.compactNow(makeAgent(false) as any, new AbortController().signal)
  } catch (e: any) {
    persistCode = e.code ?? ''
  }
  emitTrace(c, 2, 'manual_persist_err', { persistCode })
  console.log(`CASE_PASS|${c}`)
}

async function main() {
  await case1SelectCompactableRange()
  await case2CompactSurfaceRegionAndLock()
  await case3AutoListenersAndDedup()
  await case4CompactIfNeededAndOverflow()
  await case5CompactNowManualAndErrors()
  console.log('ALL_SPEC_PASS|5')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
