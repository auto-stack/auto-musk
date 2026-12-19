import { Context } from '@deepseek-ai/cordis'
import { createUserMessage, ReasoningEffortId } from '@deepseek-ai/dsh-llm'
import { foldConsumedWork } from './rc/packages/core/agent/src/consumed-work.ts'
import { installTurnArchiveAdmission } from './rc/packages/core/agent/src/archive-admission.ts'
import { agentCarrier, agentEvents, assembleContextFor, emitAgentEvent } from './rc/packages/core/agent/src/dispatch.ts'
import { turnBoundaryProjectionDefinition } from './rc/packages/core/agent/src/projection.ts'
import {
  AgentModel,
  installModelSelection,
  modelSelectionProjectionDefinition,
} from './rc/packages/core/agent/src/model-selection.ts'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

function captureErrMsg(fn: () => unknown): string {
  try {
    fn()
    return 'DID_NOT_THROW'
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

function makeMsg(text: string) {
  return createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'user' } })
}

function case1(): void {
  const c = 'case_1_v01_consumed_work_fold'
  const emptyRes = foldConsumedWork([])
  const steppedRes = foldConsumedWork([
    { type: 'turn/start', seq: 0, time: 1, data: { turn: 1 } },
    { type: 'step/start', seq: 1, time: 2, data: { turn: 1, step: 1 } },
    { type: 'turn/end', seq: 2, time: 3, data: { turn: 1, reason: { kind: 'completed' } } },
  ] as never)
  const failedClaimRes = foldConsumedWork([
    { type: 'turn/start', seq: 0, time: 1, data: { turn: 1 } },
    { type: 'step/start', seq: 1, time: 2, data: { turn: 1, step: 1 } },
    { type: 'turn/end', seq: 2, time: 3, data: { turn: 1, reason: { kind: 'completed' } } },
    { type: 'turn/start', seq: 3, time: 4, data: { turn: 2 } },
    { type: 'agent/inbox/spliced', seq: 4, time: 5, data: { target: 'next-turn', start: 0, removedCount: 1, inserted: [] } },
    { type: 'turn/end', seq: 5, time: 6, data: { turn: 2, reason: { kind: 'error', error: { message: 'ENOSPC', code: 'UNKNOWN' } } } },
  ] as never)
  const emptiedClaimRes = foldConsumedWork([
    { type: 'turn/start', seq: 0, time: 1, data: { turn: 1 } },
    { type: 'step/start', seq: 1, time: 2, data: { turn: 1, step: 1 } },
    { type: 'turn/end', seq: 2, time: 3, data: { turn: 1, reason: { kind: 'completed' } } },
    { type: 'turn/start', seq: 3, time: 4, data: { turn: 2 } },
    { type: 'agent/inbox/spliced', seq: 4, time: 5, data: { target: 'next-turn', start: 0, removedCount: 1, inserted: [] } },
    { type: 'turn/end', seq: 5, time: 6, data: { turn: 2, reason: { kind: 'completed' } } },
  ] as never)

  trace(c, 1, 'stepped_and_claims', {
    emptyHasEnd: 'end' in emptyRes,
    emptyDropped: emptyRes.droppedUnrun,
    steppedTurn: steppedRes.end?.data.turn ?? null,
    steppedDropped: steppedRes.droppedUnrun,
    failedClaimTurn: failedClaimRes.end?.data.turn ?? null,
    emptiedClaimTurn: emptiedClaimRes.end?.data.turn ?? null,
  })

  const droppedRes = foldConsumedWork([
    { type: 'turn/start', seq: 0, time: 1, data: { turn: 1 } },
    { type: 'step/start', seq: 1, time: 2, data: { turn: 1, step: 1 } },
    { type: 'turn/end', seq: 2, time: 3, data: { turn: 1, reason: { kind: 'completed' } } },
    { type: 'agent/inbox/spliced', seq: 3, time: 4, data: { target: 'next-turn', start: 0, removedCount: 1, inserted: [], outcome: 'canceled' } },
  ] as never)
  const replacedRes = foldConsumedWork([
    { type: 'turn/start', seq: 0, time: 1, data: { turn: 1 } },
    { type: 'step/start', seq: 1, time: 2, data: { turn: 1, step: 1 } },
    { type: 'turn/end', seq: 2, time: 3, data: { turn: 1, reason: { kind: 'completed' } } },
    { type: 'agent/inbox/spliced', seq: 3, time: 4, data: { target: 'next-turn', start: 0, removedCount: 1, inserted: [makeMsg('r')], outcome: 'canceled' } },
  ] as never)
  const absorbedRes = foldConsumedWork([
    { type: 'turn/start', seq: 0, time: 1, data: { turn: 1 } },
    { type: 'step/start', seq: 1, time: 2, data: { turn: 1, step: 1 } },
    { type: 'turn/end', seq: 2, time: 3, data: { turn: 1, reason: { kind: 'completed' } } },
    { type: 'agent/inbox/spliced', seq: 3, time: 4, data: { target: 'next-turn', start: 0, removedCount: 1, inserted: [], outcome: 'canceled' } },
    { type: 'turn/start', seq: 4, time: 5, data: { turn: 2 } },
    { type: 'step/start', seq: 5, time: 6, data: { turn: 2, step: 1 } },
    { type: 'turn/end', seq: 6, time: 7, data: { turn: 2, reason: { kind: 'completed' } } },
  ] as never)

  trace(c, 2, 'canceled_and_absorbed', {
    droppedTurn: droppedRes.end?.data.turn ?? null,
    droppedUnrun: droppedRes.droppedUnrun,
    replacedDropped: replacedRes.droppedUnrun,
    absorbedTurn: absorbedRes.end?.data.turn ?? null,
    absorbedDropped: absorbedRes.droppedUnrun,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_archive_admission_and_dispatch'
  const ctx = new Context()
  const cancels: unknown[] = []
  const agents = new Map<string, { status: string; cancel: (cause: unknown) => void }>()
  agents.set('busy', { status: 'running', cancel: (cause) => { cancels.push(cause) } })
  agents.set('idle', { status: 'idle', cancel: (cause) => { cancels.push(cause) } })
  installTurnArchiveAdmission(ctx, (sid) => agents.get(sid) as never)
  ctx.on('workspace/session-activity' as never, (async (_req: unknown, next: () => Promise<unknown[]>) => [
    ...(await next()),
    { kind: 'probe' },
  ]) as never)

  const busyAct = await ctx.waterfall('workspace/session-activity' as never, { sessionId: 'busy' } as never, (() => Promise.resolve([])) as never)
  const idleAct = await ctx.waterfall('workspace/session-activity' as never, { sessionId: 'idle' } as never, (() => Promise.resolve([])) as never)
  await ctx.parallel('workspace/session-stop' as never, { sessionId: 'busy' } as never)
  await ctx.parallel('workspace/session-stop' as never, { sessionId: 'idle' } as never)

  trace(c, 1, 'archive_admission', {
    busyAct,
    idleAct,
    cancels,
  })

  const dctx = new Context()
  const warnings: string[] = []
  const logger = dctx.logger as unknown as { warn: (msg: string) => void }
  logger.warn = (msg: string) => { warnings.push(String(msg)) }
  const seen: string[] = []
  const fakeAgent = { id: 'a-1' } as never
  const carrier = agentCarrier(fakeAgent)
  dctx.on('agent/test' as never, ((payload: { agent: unknown; label: string }) => {
    seen.push(`l1:${payload.agent === fakeAgent}:${payload.label}`)
    throw new Error('boom-sync')
  }) as never)
  dctx.on('agent/test' as never, ((payload: { agent: unknown; label: string }) => {
    seen.push(`l2:${payload.agent === fakeAgent}:${payload.label}`)
    return Promise.reject(new Error('boom-async'))
  }) as never)
  emitAgentEvent(dctx, fakeAgent, 'agent/test' as never, { agent: { spoof: true }, label: 'ok' } as never)
  await Promise.resolve()
  await Promise.resolve()

  const disp = agentEvents(dctx, fakeAgent, carrier)
  dctx.on('agent/wf' as never, ((payload: { agent: unknown; v: number }, next: () => Promise<number>) =>
    next().then(r => r + payload.v)) as never)
  const wfOut = await disp.waterfall('agent/wf' as never, { v: 10 } as never, (() => Promise.resolve(5)) as never)
  const acNoSig = assembleContextFor(fakeAgent)
  const acSig = assembleContextFor(fakeAgent, new AbortController().signal)

  trace(c, 2, 'dispatch_and_assemble', {
    seen,
    warnCount: warnings.length,
    warn0: warnings[0] ?? null,
    warn1: warnings[1] ?? null,
    wfOut,
    acNoSigHasSig: 'signal' in acNoSig,
    acSigHasSig: 'signal' in acSig,
    acSameScope: acNoSig.agent === acNoSig.scope,
  })
  console.log(`CASE_PASS|${c}`)
}

function case3(): void {
  const c = 'case_3_v03_turn_boundary_and_model_selection_projection'
  const tb = turnBoundaryProjectionDefinition
  const s0 = tb.init()
  const s1 = tb.apply(s0, { type: 'turn/start', seq: 0, time: 1, data: { turn: 1 } } as never)
  const s2 = tb.apply(s1, { type: 'step/start', seq: 1, time: 2, data: { turn: 1, step: 1 } } as never)
  const s3 = tb.apply(s2, { type: 'step/end', seq: 2, time: 3, data: { turn: 1, step: 1 } } as never)
  const s4 = tb.apply(s3, { type: 'turn/end', seq: 3, time: 4, data: { turn: 1, reason: { kind: 'completed' } } } as never)
  const parsed = tb.stateSchema.parse(s4)
  const badParsed = captureErrMsg(() => tb.stateSchema.parse({ openTurnStartSeq: -1, lastStepStartSeq: null, lastStepBoundary: null, lastTurn: 0 }))

  trace(c, 1, 'turn_boundary_projection', {
    key: tb.key,
    stateVersion: tb.stateVersion,
    s0,
    s1,
    s2,
    s3,
    s4,
    parsed,
    badThrew: badParsed !== 'DID_NOT_THROW',
  })

  const ms = modelSelectionProjectionDefinition
  const m0 = ms.init()
  const selA = { provider: 'alpha', model: 'a0' }
  const selB = { provider: 'beta', model: 'b1', reasoningEffort: ReasoningEffortId('high') }
  const m1 = ms.apply(m0, { type: 'model/selection', seq: 0, time: 1, data: selB } as never)
  const m1Same = ms.apply(m1, { type: 'model/selection', seq: 1, time: 2, data: { ...selB } } as never) === m1
  const m2 = ms.apply(m1, {
    type: 'request/header',
    seq: 2,
    time: 3,
    data: { header: { config: { ...selA, reasoningEffort: ReasoningEffortId('low') }, adapterDefaults: { reasoningEffort: true } }, reason: 'initial' },
  } as never)
  const m3 = ms.apply(m2, {
    type: 'request/header',
    seq: 3,
    time: 4,
    data: { header: { config: selB }, reason: 'initial' },
  } as never)
  const m3Same = ms.apply(m3, {
    type: 'request/header',
    seq: 4,
    time: 5,
    data: { header: { config: { ...selB } }, reason: 'initial' },
  } as never) === m3
  const v2 = ms.wire.view(m2)
  const v3 = ms.wire.view(m3)

  trace(c, 2, 'model_selection_projection', {
    key: ms.key,
    stateVersion: ms.stateVersion,
    m1Same,
    m2,
    m3,
    m3Same,
    v2,
    v3,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_agent_model_and_switch_notice'
  let projState: { lastUsed: { provider: string; model: string; reasoningEffort?: string } | null; pending: { provider: string; model: string; reasoningEffort?: string } | null } = {
    lastUsed: null,
    pending: null,
  }
  const appended: Array<{ type: string; data: unknown }> = []
  const session = {
    append(type: string, data: unknown) {
      appended.push({ type, data })
      projState = modelSelectionProjectionDefinition.apply(projState as never, { type, seq: appended.length - 1, time: 1, data } as never) as never
    },
    requestHeader() {
      return { config: { provider: 'alpha', model: 'a0' } }
    },
  }
  const opts: { provider?: string; model?: string; reasoningEffort?: string } = {}
  const model = new AgentModel(() => projState as never, session as never, opts as never)
  const c0 = model.current()
  opts.provider = 'alpha'
  const c1 = model.current()
  opts.model = 'a0'
  const c2 = model.current()
  const selB = { provider: 'beta', model: 'b1', reasoningEffort: ReasoningEffortId('high') }
  model.select(selB)
  selB.model = 'mutated'
  const c3 = model.current()!
  c3.model = 'also-mutated'
  const c4 = model.current()
  model.select(c4!)

  trace(c, 1, 'agent_model_detached', {
    c0: c0 ?? null,
    c1: c1 ?? null,
    c2: c2 ?? null,
    c4: c4 ?? null,
    appendedLen: appended.length,
    appended0: appended[0] ?? null,
  })

  const ctx = new Context()
  installModelSelection(ctx)
  const fakeAgent = { session } as never
  const switched = await agentEvents(ctx, fakeAgent).waterfall(
    'agent/pre-step' as never,
    { turn: 1, step: 2, messages: [], signal: new AbortController().signal, modelSelection: { provider: 'beta', model: 'b1' } } as never,
    (() => Promise.resolve({ kind: 'enter' as const, messages: [makeMsg('hi')], startsRequestSeries: true as const })) as never,
  ) as { kind: string; messages: Array<{ content: Array<{ text: string }>; source: Record<string, unknown> }> }

  const effortOnly = await agentEvents(ctx, fakeAgent).waterfall(
    'agent/pre-step' as never,
    { turn: 1, step: 2, messages: [], signal: new AbortController().signal, modelSelection: { provider: 'alpha', model: 'a0', reasoningEffort: 'high' } } as never,
    (() => Promise.resolve({ kind: 'enter' as const, messages: [makeMsg('hi')], startsRequestSeries: true as const })) as never,
  ) as { kind: string; messages: unknown[] }

  const emptyStep1 = await agentEvents(ctx, fakeAgent).waterfall(
    'agent/pre-step' as never,
    { turn: 1, step: 1, messages: [], signal: new AbortController().signal, modelSelection: { provider: 'beta', model: 'b1' } } as never,
    (() => Promise.resolve({ kind: 'enter' as const, messages: [], startsRequestSeries: true as const })) as never,
  ) as { kind: string; messages: unknown[] }

  trace(c, 2, 'switch_notice_pre_step', {
    switchedLen: switched.messages.length,
    noticeText: switched.messages[1]?.content[0]?.text ?? null,
    noticeSource: switched.messages[1]?.source ?? null,
    effortOnlyLen: effortOnly.messages.length,
    emptyStep1Len: emptyStep1.messages.length,
  })
  console.log(`CASE_PASS|${c}`)
}

async function main(): Promise<void> {
  case1()
  await case2()
  case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

main()
