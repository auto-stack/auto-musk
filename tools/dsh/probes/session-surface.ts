import assert from 'node:assert/strict'
import { SessionLogOffset, SessionSeq } from '@deepseek-ai/dsh-session'
import type { Message, SessionEvent } from '@deepseek-ai/dsh-session'
import {
  deriveEventMessage,
  foldSurface,
  isAppendSurfaceEvent,
  isReplacementSurfaceEvent,
  isSurfaceEligibleType,
  isSurfaceEvent,
  SurfaceManager,
  validateSessionEventData,
  validateSurfaceMetadata,
} from '@deepseek-ai/dsh-session/surface'
import type { SessionMessageProjection } from '@deepseek-ai/dsh-session/surface'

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

function sysMsg(seq: number, text: string, op: unknown = 'append'): SessionEvent {
  return {
    type: 'system/message',
    seq: SessionSeq(seq),
    time: 100 + seq,
    surfaceOp: op,
    data: { message: { id: `sys-${seq}`, role: 'system', content: text.length > 0 ? [{ type: 'text', text }] : [] } },
  } as unknown as SessionEvent
}

function userMsg(seq: number, text: string, op: unknown = 'append', sourceEventSeqs?: number[]): SessionEvent {
  return {
    type: 'user/message',
    seq: SessionSeq(seq),
    time: 100 + seq,
    surfaceOp: op,
    ...(sourceEventSeqs !== undefined ? { sourceEventSeqs } : {}),
    data: { id: `usr-${seq}`, role: 'user', content: [{ type: 'text', text }] },
  } as unknown as SessionEvent
}

function toolResMsg(seq: number, text: string, op: unknown = 'append', sourceEventSeqs?: number[], meta: unknown = ['a', 'b'], msgId?: string): SessionEvent {
  return {
    type: 'tool/result',
    seq: SessionSeq(seq),
    time: 100 + seq,
    surfaceOp: op,
    ...(sourceEventSeqs !== undefined ? { sourceEventSeqs } : {}),
    data: {
      turn: 1,
      step: 1,
      meta,
      message: { id: msgId ?? `tr-${seq}`, role: 'tool', toolCallId: 'c1', isError: false, source: { kind: 'tool', callId: 'c1' }, content: [{ type: 'text', text }] },
    },
  } as unknown as SessionEvent
}

function case1(): void {
  const c = 'case_1_v01_predicates_and_derive_event_message'
  const u = userMsg(0, 'hi')
  const r = userMsg(2, 'summary', { op: 'replace', startSeq: 0, endSeq: 0 }, [0])
  const boundary = { type: 'turn/start', seq: SessionSeq(1), time: 101, data: { turn: 1 } } as unknown as SessionEvent
  const missingOp = { type: 'user/message', seq: SessionSeq(3), time: 103, data: { id: 'x', role: 'user', content: [] } } as unknown as SessionEvent
  trace(c, 1, 'surface_predicates', {
    eligUser: isSurfaceEligibleType('user/message'),
    eligTurn: isSurfaceEligibleType('turn/start'),
    isSurfUser: isSurfaceEvent(u),
    isSurfMissingOp: isSurfaceEvent(missingOp),
    isSurfBoundary: isSurfaceEvent(boundary),
    isAppUser: isAppendSurfaceEvent(u),
    isAppRep: isAppendSurfaceEvent(r),
    isRepUser: isReplacementSurfaceEvent(u),
    isRepRep: isReplacementSurfaceEvent(r),
  })

  const emptySys = sysMsg(0, '')
  const fullSys = sysMsg(1, 'prompt')
  const projMsg = { id: 'p-1', role: 'system', content: [{ type: 'text', text: 'projected' }] } as unknown as Message
  const projMap = new Map<SessionSeq, Message>([[SessionSeq(1), projMsg]])
  const tr = toolResMsg(2, 'ok')
  trace(c, 2, 'derive_event_message', {
    emptySysIsNull: deriveEventMessage(emptySys) === null,
    fullSysId: deriveEventMessage(fullSys)?.id ?? null,
    projectedId: deriveEventMessage(fullSys, projMap)?.id ?? null,
    userId: deriveEventMessage(u)?.id ?? null,
    toolResId: deriveEventMessage(tr)?.id ?? null,
    boundaryIsNull: deriveEventMessage(boundary) === null,
  })
  casePass(c)
}

function case2(): void {
  const c = 'case_2_v02_validate_event_data_and_metadata'
  const devMismatch = errMsg(() => validateSessionEventData({
    type: 'user/message',
    data: { role: 'developer', content: [] },
  } as unknown as SessionEvent, 'ev'))
  const toolBlkRole = errMsg(() => validateSessionEventData({
    type: 'assistant/message',
    data: { message: { role: 'assistant', content: [{ type: 'tool-addition', toolName: 'bash' }] } },
  } as unknown as SessionEvent, 'ev'))
  const inlineTool = errMsg(() => validateSessionEventData({
    type: 'developer/message',
    data: { message: { role: 'developer', content: [{ type: 'tool-addition', toolName: 'bash', tool: {} }] } },
  } as unknown as SessionEvent, 'ev'))
  const missingHdrSeq = errMsg(() => validateSessionEventData({
    type: 'developer/message',
    data: { message: { role: 'developer', content: [{ type: 'tool-addition', toolName: 'bash' }] } },
  } as unknown as SessionEvent, 'ev'))
  const hdrSys = errMsg(() => validateSessionEventData({
    type: 'request/header',
    data: { header: { config: {}, system: 'bad' } },
  } as unknown as SessionEvent, 'hdr'))
  const hdrEmptyTools = errMsg(() => validateSessionEventData({
    type: 'request/header',
    data: { header: { config: {}, tools: [] } },
  } as unknown as SessionEvent, 'hdr'))
  const hdrEmptyDef = errMsg(() => validateSessionEventData({
    type: 'request/header',
    data: { header: { config: {}, adapterDefaults: {} } },
  } as unknown as SessionEvent, 'hdr'))
  const badToolErr = errMsg(() => validateSessionEventData({
    type: 'tool/result',
    data: { error: { name: 'E', code: 'C' }, message: { isError: false } },
  } as unknown as SessionEvent, 'tr'))
  trace(c, 1, 'validate_session_event_data', {
    devMismatch,
    toolBlkRole,
    inlineTool,
    missingHdrSeq,
    hdrSys,
    hdrEmptyTools,
    hdrEmptyDef,
    badToolErr,
  })

  const ignorableOk = validateSurfaceMetadata({
    type: 'external/future-event',
    seq: SessionSeq(1),
    time: 10,
    ignorable: true,
    surfaceOp: { weird: true },
    data: {},
  } as unknown as SessionEvent)
  const nonEligOp = errMsg(() => validateSurfaceMetadata({
    type: 'turn/start',
    seq: SessionSeq(1),
    time: 10,
    surfaceOp: 'append',
    data: { turn: 1 },
  } as unknown as SessionEvent))
  const missingOp = errMsg(() => validateSurfaceMetadata({
    type: 'user/message',
    seq: SessionSeq(1),
    time: 10,
    data: {},
  } as unknown as SessionEvent))
  const badRepShape = errMsg(() => validateSurfaceMetadata(userMsg(2, 'x', { op: 'replace', startSeq: 0, endSeq: 0, extra: 1 })))
  const futureRep = errMsg(() => validateSurfaceMetadata(userMsg(2, 'x', { op: 'replace', startSeq: 0, endSeq: 2 }, [0])))
  const dupSrc = errMsg(() => validateSurfaceMetadata(userMsg(2, 'x', 'append', [0, 0])))
  const asstSrc = errMsg(() => validateSurfaceMetadata({
    type: 'assistant/message',
    seq: SessionSeq(2),
    time: 10,
    surfaceOp: 'append',
    sourceEventSeqs: [0],
    data: { turn: 1, step: 1, stream: [], message: { role: 'assistant', content: [] } },
  } as unknown as SessionEvent))
  trace(c, 2, 'validate_surface_metadata', {
    ignorableUndef: ignorableOk === undefined,
    nonEligOp,
    missingOp,
    badRepShape,
    futureRep,
    dupSrc,
    asstSrc,
  })
  casePass(c)
}

function case3(): void {
  const c = 'case_3_v03_fold_surface_and_replacement_guards'
  const log1 = [
    sysMsg(0, 'sys'),
    userMsg(1, 'u1'),
    toolResMsg(2, 'orig', 'append', undefined, ['a', 'b']),
    toolResMsg(3, 'rewritten', { op: 'replace', startSeq: 2, endSeq: 2 }, [2], ['a', 'b'], 'tr-2'),
    userMsg(4, 'compact', { op: 'replace', startSeq: 1, endSeq: 3 }, [1, 3]),
  ]
  const res1 = foldSurface(log1)
  trace(c, 1, 'fold_replace_and_rewrite', {
    nodes: res1.nodes,
    repSeqs: res1.replacements.map(r => r.seq),
    repShadowed: res1.replacements.map(r => r.shadowedSeqs),
  })

  const sysHeadErr = errMsg(() => foldSurface([
    sysMsg(0, 'sys'),
    userMsg(1, 'u1'),
    userMsg(2, 'bad', { op: 'replace', startSeq: 0, endSeq: 1 }, [0, 1]),
  ]))
  const missingShadowErr = errMsg(() => foldSurface([
    sysMsg(0, 'sys'),
    userMsg(1, 'u1'),
    userMsg(2, 'bad', { op: 'replace', startSeq: 1, endSeq: 1 }),
  ]))
  const multiToolRepErr = errMsg(() => foldSurface([
    sysMsg(0, 'sys'),
    userMsg(1, 'u1'),
    toolResMsg(2, 'orig'),
    toolResMsg(3, 'bad', { op: 'replace', startSeq: 1, endSeq: 2 }, [1, 2]),
  ]))
  const driftToolRepErr = errMsg(() => foldSurface([
    sysMsg(0, 'sys'),
    toolResMsg(1, 'orig', 'append', undefined, ['a', 'b']),
    toolResMsg(2, 'bad', { op: 'replace', startSeq: 1, endSeq: 1 }, [1], ['a', 'c'], 'tr-1'),
  ]))
  const nonContigErr = errMsg(() => foldSurface([sysMsg(5, 'sys')]))
  const hdrEv = {
    type: 'request/header', seq: SessionSeq(0), time: 100,
    data: { header: { config: {}, tools: [{ name: 'bash', description: 'run', parameters: { type: 'object' } }] }, reason: 'initial' },
  } as unknown as SessionEvent
  const devGood = {
    type: 'developer/message', seq: SessionSeq(1), time: 101, surfaceOp: 'append',
    data: { headerSeq: 0, message: { id: 'd1', role: 'developer', content: [{ type: 'tool-addition', toolName: 'bash' }] } },
  } as unknown as SessionEvent
  const devBad = {
    type: 'developer/message', seq: SessionSeq(1), time: 101, surfaceOp: 'append',
    data: { headerSeq: 0, message: { id: 'd2', role: 'developer', content: [{ type: 'tool-addition', toolName: 'missing' }] } },
  } as unknown as SessionEvent
  trace(c, 2, 'fold_guards_and_dev_header', {
    sysHeadErr,
    missingShadowErr,
    multiToolRepErr,
    driftToolRepErr,
    nonContigErr,
    devGoodNodes: foldSurface([hdrEv, devGood]).nodes,
    devBadErr: errMsg(() => foldSurface([hdrEv, devBad])),
  })
  casePass(c)
}

function case4(): void {
  const c = 'case_4_v04_surface_manager_and_projections'
  const log: SessionEvent[] = [userMsg(10, 'window-start')]
  const proj: SessionMessageProjection = {
    type: 'image/offload' as SessionEvent['type'],
    project(ev, ctx) {
      const m = new Map<SessionSeq, Message>()
      const targetSeq = (ev.data as { targetSeq: SessionSeq }).targetSeq
      const baseText = `${ctx.baseSeq}:${ctx.events.length}:${ctx.nodes.length}`
      m.set(targetSeq, { id: `off-${targetSeq}`, role: 'user', content: [{ type: 'text', text: baseText }] } as unknown as Message)
      return m
    },
  }
  const projections: SessionMessageProjection[] = [proj]
  const mgr = new SurfaceManager(log, SessionLogOffset(10), projections)
  const cand1 = userMsg(11, 'u11')
  mgr.validateNext(cand1)
  log.push(cand1)
  const offload = { type: 'image/offload', seq: SessionSeq(12), time: 112, data: { targetSeq: 10 } } as unknown as SessionEvent
  const commit = mgr.prepareBatch([offload])
  log.push(offload)
  commit()
  const derived10 = mgr.deriveEventMessage(log[0]!)
  const missingProjErr = errMsg(() => foldSurface([
    userMsg(0, 'u0'),
    { type: 'image/offload', seq: SessionSeq(1), time: 1, data: {} } as unknown as SessionEvent,
  ]))
  trace(c, 1, 'surface_manager_window_and_proj', {
    nodes: mgr.nodes,
    replaceGen: mgr.replaceGeneration,
    contentGen: mgr.contentGeneration,
    derived10Id: derived10?.id ?? null,
    derived10Text: derived10?.content[0]?.type === 'text' ? derived10.content[0].text : null,
    missingProjErr,
  })

  const batchRep = [
    userMsg(13, 'u13'),
    userMsg(14, 'rep', { op: 'replace', startSeq: 11, endSeq: 13 }, [11, 13]),
  ]
  const commit2 = mgr.prepareBatch(batchRep)
  log.push(...batchRep)
  commit2()
  const afterNodes = [...mgr.nodes]
  const afterReplaceGen = mgr.replaceGeneration
  const afterContentGen = mgr.contentGeneration
  projections.pop()
  const removedErr = errMsg(() => mgr.nodes)
  trace(c, 2, 'batch_replace_and_projection_removal', {
    afterNodes,
    afterReplaceGen,
    afterContentGen,
    removedErr,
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
