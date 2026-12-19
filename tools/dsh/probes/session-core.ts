import assert from 'node:assert/strict'
import { createMessage, createToolResultMessage, ToolCallId } from '@deepseek-ai/dsh-llm'
import {
  buildForkSeed,
  canonicalHeader,
  decodeSeqRanges,
  encodeSeqRanges,
  foldRequestHeader,
  headerEquals,
  interruptedTurnClosers,
  KNOWN_SESSION_EVENT_TYPES,
  SESSION_FORMAT_VERSION,
  SessionId,
  SessionLogOffset,
  SessionSeq,
  TOOL_NOT_STARTED,
  TOOL_OUTCOME_UNKNOWN,
  ToolCallRecovery,
} from '@deepseek-ai/dsh-session'
import type { EpochHeader, SessionEvent, SessionSeq as SessionSeqType } from '@deepseek-ai/dsh-session'
import { MESSAGE_PROJECTION_EVENT_TYPES } from './rc/packages/core/session/src/known-event-types.ts'
import { ToolHistoryProjection } from './rc/packages/core/session/src/tool-history.ts'
import { openTurnClosers } from './rc/packages/core/session/src/repair.ts'

const rawStdoutLog = console.log.bind(console)

function trace(c: string, step: number, op: string, payload: Record<string, unknown>): void {
  rawStdoutLog(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string): void {
  rawStdoutLog(`CASE_PASS|${c}`)
}

function errMsg(fn: () => unknown): string {
  try {
    fn()
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
  assert.fail('expected call to throw')
}

function seqs(values: readonly number[]): SessionSeqType[] {
  return values.map(SessionSeq)
}

function case1(): void {
  const c = 'case_1_v01_known_events_and_brand_types'
  trace(c, 1, 'known_event_vocab', {
    formatVersion: SESSION_FORMAT_VERSION,
    knownCount: KNOWN_SESSION_EVENT_TYPES.size,
    hasUserMessage: KNOWN_SESSION_EVENT_TYPES.has('user/message'),
    hasImageOffload: KNOWN_SESSION_EVENT_TYPES.has('image/offload'),
    hasUnknown: KNOWN_SESSION_EVENT_TYPES.has('plugin:custom/event'),
    projCount: MESSAGE_PROJECTION_EVENT_TYPES.size,
    projHasImageOffload: MESSAGE_PROJECTION_EVENT_TYPES.has('image/offload'),
    sessionId: SessionId('sess-42'),
  })

  const maxSafe = Number.MAX_SAFE_INTEGER
  trace(c, 2, 'brand_numeric_validation', {
    seqZero: SessionSeq(0),
    seqMaxSafe: SessionSeq(maxSafe),
    offMaxSafe: SessionLogOffset(maxSafe - 1),
    seqNegZeroErr: errMsg(() => SessionSeq(-0)),
    seqNegErr: errMsg(() => SessionSeq(-1)),
    seqNanErr: errMsg(() => SessionSeq(Number.NaN)),
    seqUnsafeErr: errMsg(() => SessionSeq(maxSafe + 1)),
    seqStrErr: errMsg(() => SessionSeq('1' as unknown as number)),
    offInfErr: errMsg(() => SessionLogOffset(Number.POSITIVE_INFINITY)),
    offFracErr: errMsg(() => SessionLogOffset(1.5)),
  })
  casePass(c)
}

function case2(): void {
  const c = 'case_2_v02_seq_ranges_encode_decode'
  const maxSafe = Number.MAX_SAFE_INTEGER
  const rEmpty = encodeSeqRanges(seqs([]))
  const rOne = encodeSeqRanges(seqs([5]))
  const rRun = encodeSeqRanges(seqs([1, 3, 4, 5, 7]))
  const rPair = encodeSeqRanges(seqs([1, 3, 4, 7]))
  const rDesc = encodeSeqRanges(seqs([3, 2]))
  const rHigh = encodeSeqRanges(seqs([maxSafe - 1, 0, maxSafe - 2]))
  trace(c, 1, 'encode_and_roundtrip', {
    rEmpty,
    rOne,
    rRun,
    rPair,
    rDesc,
    dRun: decodeSeqRanges(rRun),
    dHigh: decodeSeqRanges(rHigh),
    dSingleRange: decodeSeqRanges([[10, 14]]),
  })

  trace(c, 2, 'decode_errors', {
    nonArr: errMsg(() => decodeSeqRanges('nope')),
    neg: errMsg(() => decodeSeqRanges([-1])),
    badPair: errMsg(() => decodeSeqRanges([[1]])),
    badOrder: errMsg(() => decodeSeqRanges([[4, 2]])),
    overlap: errMsg(() => decodeSeqRanges([[2, 5], [4, 7]])),
    exceedsOne: errMsg(() => decodeSeqRanges([0], 0)),
    exceedsRange: errMsg(() => decodeSeqRanges([[0, 10]], 10)),
  })
  casePass(c)
}

function case3(): void {
  const c = 'case_3_v03_request_header_and_tool_history'
  const baseCfg = {
    provider: 'mock',
    model: 'mock-1',
    temperature: 0.2,
  }
  const hEmpty: EpochHeader = {
    config: baseCfg,
    adapterDefaults: { reasoningEffort: false, maxTokens: false },
    tools: [],
  }
  const hCanonEmpty = canonicalHeader(hEmpty)
  const hWithTool: EpochHeader = {
    config: baseCfg,
    adapterDefaults: { reasoningEffort: true },
    tools: [{ name: 'bash', description: 'run', parameters: { type: 'object' } }],
  }
  const hWithTool2: EpochHeader = {
    config: baseCfg,
    adapterDefaults: { reasoningEffort: true },
    tools: [{ name: 'bash', description: 'run2', parameters: { type: 'object' } }],
  }
  const hCanonTool = canonicalHeader(hWithTool)
  const folded = foldRequestHeader([
    { type: 'turn/start', seq: SessionSeq(0), time: 1, data: { turn: 1 } } as SessionEvent,
    { type: 'request/header', seq: SessionSeq(1), time: 2, data: { header: hEmpty, reason: 'initial' } } as unknown as SessionEvent,
    { type: 'request/header', seq: SessionSeq(2), time: 3, data: { header: hWithTool, reason: 'tools' } } as unknown as SessionEvent,
  ])
  trace(c, 1, 'request_header_canonical_eq_fold', {
    canonEmptyKeys: Object.keys(hCanonEmpty),
    canonToolKeys: Object.keys(hCanonTool),
    eqSame: headerEquals(hCanonTool, canonicalHeader(hWithTool)),
    eqDiffTool: headerEquals(hCanonTool, canonicalHeader(hWithTool2)),
    eqDiffDefault: headerEquals(hCanonEmpty, hCanonTool),
    foldedToolName: folded?.tools?.[0]?.name ?? null,
    foldedNone: foldRequestHeader([], undefined) ?? null,
  })

  const hist = new ToolHistoryProjection()
  const bashTool = { name: 'bash', description: 'shell', parameters: { type: 'object' } }
  const readTool = { name: 'read', description: 'read file', parameters: { type: 'object' } }
  hist.apply({
    type: 'request/header', seq: SessionSeq(0), time: 1,
    data: { header: { config: baseCfg, tools: [bashTool] }, reason: 'initial' },
  } as unknown as SessionEvent)
  hist.apply({
    type: 'request/header', seq: SessionSeq(1), time: 2,
    data: { header: { config: baseCfg, tools: [bashTool, readTool] }, reason: 'tools' },
  } as unknown as SessionEvent)
  const beforeUpdateSnap = hist.snapshot()
  hist.apply({
    type: 'developer/message', seq: SessionSeq(2), time: 3,
    data: {
      headerSeq: SessionSeq(1),
      message: { id: 'dev-1', role: 'developer', content: [{ type: 'tool-addition', toolName: 'read' }] },
    },
  } as unknown as SessionEvent)
  const afterAddSnap = hist.snapshot()
  hist.apply({
    type: 'developer/message', seq: SessionSeq(3), time: 4,
    data: {
      headerSeq: SessionSeq(1),
      message: { id: 'dev-2', role: 'developer', content: [{ type: 'tool-removal', toolName: 'read' }] },
    },
  } as unknown as SessionEvent)
  const afterRemSnap = hist.snapshot()
  const missingErr = errMsg(() => hist.apply({
    type: 'developer/message', seq: SessionSeq(4), time: 5,
    data: {
      headerSeq: SessionSeq(1),
      message: { id: 'dev-3', role: 'developer', content: [{ type: 'tool-addition', toolName: 'ghost' }] },
    },
  } as unknown as SessionEvent))
  const hist2 = new ToolHistoryProjection()
  hist2.apply({
    type: 'request/header', seq: SessionSeq(0), time: 1,
    data: { header: { config: baseCfg, tools: [bashTool] }, reason: 'initial' },
  } as unknown as SessionEvent)
  hist2.apply({
    type: 'request/header', seq: SessionSeq(1), time: 2,
    data: { header: { config: baseCfg, tools: [{ ...bashTool, description: 'shell-v2' }] }, reason: 'tools' },
  } as unknown as SessionEvent)
  trace(c, 2, 'tool_history_projection', {
    beforeUpdateTools: beforeUpdateSnap.tools.map(t => t.name),
    beforeUpdateCount: beforeUpdateSnap.updates.length,
    afterAddTools: afterAddSnap.tools.map(t => t.name),
    afterAddUpdateCount: afterAddSnap.updates.length,
    afterAddAddedName: afterAddSnap.updates[0]?.additions[0]?.name ?? null,
    afterRemTools: afterRemSnap.tools.map(t => t.name),
    afterRemUpdateCount: afterRemSnap.updates.length,
    missingErr,
    redeclaredDesc: hist2.snapshot().tools[0]?.description ?? null,
    snapFrozen: Object.isFrozen(afterAddSnap),
  })
  casePass(c)
}

function liveAssistantEvent(seq: number, time: number): SessionEvent<'assistant/message'> {
  return {
    type: 'assistant/message',
    seq: SessionSeq(seq),
    time,
    surfaceOp: 'append',
    data: {
      turn: 3,
      step: 2,
      stream: [],
      message: createMessage({
        role: 'assistant',
        source: { kind: 'model', provider: 'mock', model: 'mock' },
        content: [
          { type: 'tool-call', id: ToolCallId('started'), name: 'bash', arguments: '{}' },
          { type: 'tool-call', id: ToolCallId('pending'), name: 'bash', arguments: '{}' },
        ],
      }),
    },
  }
}

function case4(): void {
  const c = 'case_4_v04_repair_recovery_and_fork_seed'
  const rec = new ToolCallRecovery()
  rec.observe({ type: 'step/start', seq: SessionSeq(20), time: 100, data: { turn: 3, step: 2 } })
  rec.observe(liveAssistantEvent(21, 110))
  rec.observe({
    type: 'tool/call', seq: SessionSeq(22), time: 120,
    data: { turn: 3, step: 2, callId: ToolCallId('started'), name: 'bash', arguments: '{}' },
  })
  // Ignored replacement result for same id
  rec.observe({
    type: 'tool/result', seq: SessionSeq(23), time: 125,
    surfaceOp: { op: 'replace', startSeq: SessionSeq(10), endSeq: SessionSeq(10) },
    sourceEventSeqs: [SessionSeq(10)],
    data: {
      turn: 3, step: 2,
      message: createToolResultMessage({ callId: ToolCallId('started'), content: [{ type: 'text', text: 'old' }], isError: false }),
    },
  })
  const firstRes = rec.results()
  rec.observe(firstRes[0]!)
  const afterOneAck = rec.results()
  trace(c, 1, 'tool_call_recovery', {
    notStartedCode: TOOL_NOT_STARTED,
    unknownCode: TOOL_OUTCOME_UNKNOWN,
    firstSummary: firstRes.map(e => ({
      seq: e.seq,
      time: e.time,
      callId: e.data.message.toolCallId,
      code: e.data.error?.code ?? null,
      srcSeqs: e.sourceEventSeqs ?? null,
    })),
    afterOneAckIds: afterOneAck.map(e => e.data.message.toolCallId),
    msgFrozen: Object.isFrozen(firstRes[0]!.data.message),
  })

  const balanced: SessionEvent[] = [
    { type: 'turn/start', seq: SessionSeq(0), time: 10, data: { turn: 1 } },
    { type: 'turn/end', seq: SessionSeq(1), time: 20, data: { turn: 1, reason: { kind: 'completed' } } },
  ]
  const openEvents: SessionEvent[] = [
    { type: 'turn/start', seq: SessionSeq(0), time: 10, data: { turn: 3 } },
    { type: 'step/start', seq: SessionSeq(1), time: 15, data: { turn: 3, step: 2 } },
    liveAssistantEvent(2, 20),
    { type: 'tool/call', seq: SessionSeq(3), time: 25, data: { turn: 3, step: 2, callId: ToolCallId('started'), name: 'bash', arguments: '{}' } },
  ]
  const intClosers = interruptedTurnClosers(openEvents)
  const forkSeed = buildForkSeed(openEvents, SessionSeq(3))
  const r0 = intClosers[0] as SessionEvent<'tool/result'>
  const r1 = intClosers[1] as SessionEvent<'tool/result'>
  const f0 = forkSeed[5] as SessionEvent<'tool/result'>
  const f1 = forkSeed[6] as SessionEvent<'tool/result'>
  trace(c, 2, 'closers_and_fork_seed', {
    emptyClosers: openTurnClosers([], { kind: 'interrupted' }).length,
    balancedClosers: openTurnClosers(balanced, { kind: 'interrupted' }).length,
    intTypes: intClosers.map(e => e.type),
    intSeqs: intClosers.map(e => e.seq),
    intStartedText: r0.data.message.content[0]?.type === 'text' ? r0.data.message.content[0].text : null,
    intNotStartedText: r1.data.message.content[0]?.type === 'text' ? r1.data.message.content[0].text : null,
    forkTypes: forkSeed.map(e => e.type),
    forkSeqs: forkSeed.map(e => e.seq),
    forkEndSeedTime: forkSeed[4]!.time,
    forkStartedText: f0.data.message.content[0]?.type === 'text' ? f0.data.message.content[0].text : null,
    forkNotStartedText: f1.data.message.content[0]?.type === 'text' ? f1.data.message.content[0].text : null,
    forkEndReason: (forkSeed.at(-1) as SessionEvent<'turn/end'>).data.reason.kind,
  })
  casePass(c)
}

function main(): void {
  case1()
  case2()
  case3()
  case4()
  rawStdoutLog('ALL_SPEC_PASS|4')
}

main()
