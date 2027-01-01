import { HarnessError } from './rc/packages/llm/llm/src/index.ts'
import {
  SESSION_QUERY_READ_WINDOW_MAX,
  SESSION_QUERY_DEFAULT_PERSISTED_INSPECT_CONCURRENCY,
  SESSION_QUERY_DEFAULT_PREPARED_SESSION_CACHE_SIZE,
  SessionQueryError,
} from './rc/packages/session-query/session-query/src/config.ts'
import { SessionSearchCursor } from './rc/packages/session-query/session-query/src/cursor.ts'
import { assertSessionHeadersCompatible } from './rc/packages/session-query/session-query/src/sources.ts'
import { readColdSessionLog } from './rc/packages/session-query/session-query/src/cold-read.ts'
import { extractSessionEventText } from './rc/packages/session-query/session-query/src/extraction.ts'
import {
  buildSessionEventRecords,
  buildSessionEventSearchDocuments,
} from './rc/packages/session-query/session-query/src/documents.ts'
import {
  compileSessionTextFilter,
  filterSessionEventDocuments,
  filterSessionResults,
  materializeSessionEventResultFilters,
  materializeSessionResultFilters,
} from './rc/packages/session-query/session-query/src/filters.ts'
import {
  currentSurfaceEvents,
  eventRecords,
  traceEvent,
  traceSession,
} from './rc/packages/session-query/session-query/src/tracing.ts'

function emit(caseId: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ case: caseId, step, op, ...payload }))
}

function captureErr(fn: () => unknown): Record<string, unknown> {
  try {
    fn()
    return { threw: false }
  } catch (err) {
    const e: any = err
    return {
      threw: true,
      name: e?.name ?? '',
      code: e?.code ?? '',
      message: e?.message ?? String(err),
      isSqe: err instanceof SessionQueryError,
      isHarness: err instanceof HarnessError,
      isError: err instanceof Error,
    }
  }
}

function makeHeader(id: string, createdAt: number, extra: Record<string, unknown> = {}): any {
  return { version: 4, id, createdAt, isSeeded: false, ...extra }
}

function makeRecord(id: string, createdAt: number, opts: Record<string, unknown> = {}): any {
  const { live = true, persisted = false, ...hdrExtra } = opts
  return { header: makeHeader(id, createdAt, hdrExtra), live, persisted }
}

async function case1(): Promise<void> {
  const id = 'case_1_errors_cursor_sources_and_cold_read'
  const cause = new Error('root-boom')
  const err = new SessionQueryError('query bad', 'SESSION_QUERY_INVALID_QUERY', { cause })
  const cur = SessionSearchCursor('tok-42')
  const hA = makeHeader('s1', 100, { cwd: '/repo', delegationDepth: 0 })
  const hB = makeHeader('s1', 100, { cwd: '/repo' })
  const compatOk = captureErr(() => assertSessionHeadersCompatible(hA, hB))
  const compatBad = captureErr(() => assertSessionHeadersCompatible(hA, makeHeader('s1', 100, { cwd: '/other' })))
  emit(id, 1, 'config_cursor_sources', {
    winMax: SESSION_QUERY_READ_WINDOW_MAX,
    conc: SESSION_QUERY_DEFAULT_PERSISTED_INSPECT_CONCURRENCY,
    cacheSz: SESSION_QUERY_DEFAULT_PREPARED_SESSION_CACHE_SIZE,
    cursor: cur,
    errName: err.name,
    errCode: err.code,
    errMsg: err.message,
    errHasCause: err.cause === cause,
    isSqe: err instanceof SessionQueryError,
    isHarness: err instanceof HarnessError,
    isError: err instanceof Error,
    compatOk: compatOk.threw === false,
    compatBadCode: compatBad.code,
    compatBadMsg: compatBad.message,
  })

  const calls: string[] = []
  const sig = { tag: 'sig' } as any
  const persistenceOk: any = {
    async open(sid: string, mode: string, opts: any) {
      calls.push(`open:${sid}:${mode}:${opts?.signal === sig}`)
      return {
        header: makeHeader('c1', 10),
        inheritedEventCount: 0,
        async read(offset: number, _len: any, rOpts: any) {
          calls.push(`read:${offset}:${rOpts?.signal === sig}`)
          return {
            eventState: 'owned',
            events: [{ type: 'turn/start', seq: 0, time: 1, data: { turn: 1 } }],
          }
        },
        async close() {
          calls.push('close')
        },
      }
    },
  }
  const cold = await readColdSessionLog(persistenceOk, 'c1' as any, sig)

  const readFailCalls: string[] = []
  const persistenceReadErr: any = {
    async open() {
      return {
        header: makeHeader('c2', 10),
        inheritedEventCount: 0,
        async read() {
          readFailCalls.push('read-throw')
          throw new Error('read-boom')
        },
        async close() {
          readFailCalls.push('close-throw')
          throw new Error('close-ignored')
        },
      }
    },
  }
  let readErrMsg = ''
  try {
    await readColdSessionLog(persistenceReadErr, 'c2' as any)
  } catch (e: any) {
    readErrMsg = e.message
  }

  const persistenceCloseErr: any = {
    async open() {
      return {
        header: makeHeader('c3', 10),
        inheritedEventCount: 0,
        async read() {
          return { eventState: 'owned', events: [] }
        },
        async close() {
          throw new Error('close-boom')
        },
      }
    },
  }
  let closeErrMsg = ''
  try {
    await readColdSessionLog(persistenceCloseErr, 'c3' as any)
  } catch (e: any) {
    closeErrMsg = e.message
  }

  emit(id, 2, 'cold_read', {
    calls,
    eventState: cold.eventState,
    eventTypes: cold.events.map((e: any) => e.type),
    readFailCalls,
    readErrMsg,
    closeErrMsg,
  })
  console.log(`CASE_PASS|${id}`)
}

function case2(): void {
  const id = 'case_2_extraction_and_documents'
  const uMsg: any = {
    type: 'user/message',
    seq: 0,
    time: 10,
    surfaceOp: 'append',
    data: { id: 'm0', role: 'user', content: [{ type: 'text', text: '\u00A0Hello\u3000' }, { type: 'reasoning', text: 'hidden' }], source: { kind: 'user' } },
  }
  const aMsg: any = {
    type: 'assistant/message',
    seq: 1,
    time: 20,
    surfaceOp: 'append',
    data: { turn: 1, step: 1, message: { id: 'm1', role: 'assistant', content: [{ type: 'text', text: '  reply  ' }, { type: 'tool-call', name: 'ls', arguments: '{}' }], source: { kind: 'model' } } },
  }
  const tCall: any = { type: 'tool/call', seq: 2, time: 30, data: { name: 'read', arguments: '{"p":"a"}' } }
  const tRes: any = {
    type: 'tool/result',
    seq: 3,
    time: 40,
    data: { message: { id: 'm3', role: 'tool', content: [{ type: 'text', text: '  out  ' }] }, error: { name: 'ToolErr', code: 'E_FAIL' } },
  }
  const todoEv: any = { type: 'todo/write', seq: 4, time: 50, data: { todos: [{ status: 'pending', content: ' ship ' }] } }
  const endErr: any = { type: 'turn/end', seq: 5, time: 60, data: { turn: 1, reason: { kind: 'error', error: { message: 'boom' } } } }
  const endAbort: any = { type: 'turn/end', seq: 6, time: 61, data: { turn: 1, reason: { kind: 'aborted' } } }
  const endMax: any = { type: 'turn/end', seq: 7, time: 62, data: { turn: 1, reason: { kind: 'max-tokens' } } }
  const endDone: any = { type: 'turn/end', seq: 8, time: 63, data: { turn: 1, reason: { kind: 'completed' } } }
  const tStart: any = { type: 'turn/start', seq: 9, time: 64, data: { turn: 1 } }
  const unknownEv: any = { type: 'custom/unknown', seq: 10, time: 65, data: { text: 'skip' } }

  emit(id, 1, 'extraction', {
    uText: extractSessionEventText(uMsg),
    aText: extractSessionEventText(aMsg),
    tCallText: extractSessionEventText(tCall),
    tResText: extractSessionEventText(tRes),
    todoText: extractSessionEventText(todoEv),
    endErrText: extractSessionEventText(endErr),
    endAbortText: extractSessionEventText(endAbort),
    endMaxText: extractSessionEventText(endMax),
    endDoneText: extractSessionEventText(endDone),
    tStartText: extractSessionEventText(tStart),
    unknownText: extractSessionEventText(unknownEv),
  })

  const e0: any = { type: 'user/message', seq: 0, time: 1, surfaceOp: 'append', data: { id: 'e0', role: 'user', content: [{ type: 'text', text: 'first' }], source: { kind: 'user' } } }
  const e1: any = { type: 'turn/start', seq: 1, time: 2, data: { turn: 1 } }
  const e2: any = {
    type: 'user/message',
    seq: 2,
    time: 3,
    surfaceOp: { op: 'replace', startSeq: 0, endSeq: 0 },
    sourceEventSeqs: [0],
    data: { id: 'e2', role: 'user', content: [{ type: 'text', text: 'second' }], source: { kind: 'user' } },
  }
  const recs = buildSessionEventRecords('sid' as any, [e0, e1, e2])
  const docs = buildSessionEventSearchDocuments('sid' as any, [e0, e1, e2])
  const badSurf = captureErr(() => buildSessionEventRecords('sid' as any, [e1, { type: 'turn/start', seq: 5, time: 2, data: { turn: 1 } } as any]))
  emit(id, 2, 'documents', {
    recs: recs.map((r: any) => ({ seq: r.seq, surface: r.surface })),
    docs: docs.map((d: any) => ({ seq: d.seq, surface: d.surface, text: d.text })),
    badSurfCode: badSurf.code,
    badSurfIsSqe: badSurf.isSqe,
  })
  console.log(`CASE_PASS|${id}`)
}

function case3(): void {
  const id = 'case_3_filters_and_text_compiler'
  const sFilters: any[] = [
    { kind: 'id', values: ['a', 'b'] },
    { kind: 'cwd', values: [null, '/r'] },
    { kind: 'created-at', from: 10 },
    { kind: 'parent', values: [null] },
    { kind: 'availability', values: ['live'] },
  ]
  const matS = materializeSessionResultFilters(sFilters)
  const eFilters: any[] = [
    { kind: 'seq', from: 0, to: 5 },
    { kind: 'time', to: 100 },
    { kind: 'type', values: ['user/message'] },
    { kind: 'surface', values: ['current', 'shadowed'] },
    { kind: 'text', text: 'hello world' },
  ]
  const matE = materializeSessionEventResultFilters(eFilters)
  sFilters[0].values.push('mutated')
  const badAvail = captureErr(() => materializeSessionResultFilters([{ kind: 'availability', values: ['bad' as any] }]))
  const badRange = captureErr(() => materializeSessionEventResultFilters([{ kind: 'seq', from: 5, to: 2 }]))
  const badInf = captureErr(() => materializeSessionEventResultFilters([{ kind: 'time', from: Infinity }]))
  const badKind = captureErr(() => materializeSessionResultFilters([{ kind: 'nope' } as any]))
  emit(id, 1, 'materialize_filters', {
    matSIdLen: (matS[0] as any).values.length,
    matSHasTo: Object.prototype.hasOwnProperty.call(matS[2], 'to'),
    matECount: matE.length,
    matEHasFrom: Object.prototype.hasOwnProperty.call(matE[1], 'from'),
    badAvailCode: badAvail.code,
    badRangeCode: badRange.code,
    badInfCode: badInf.code,
    badKindMsg: badKind.message,
  })

  const records = [
    makeRecord('a', 10, { live: true, persisted: false }),
    makeRecord('b', 5, { live: true, persisted: false }),
    makeRecord('c', 20, { cwd: '/x', live: true, persisted: false }),
    makeRecord('d', 30, { cwd: '/r', live: false, persisted: true }),
  ]
  const filteredS = filterSessionResults(records, [
    { kind: 'cwd', values: [null] },
    { kind: 'created-at', from: 10 },
    { kind: 'availability', values: ['live'] },
  ])
  const docs: any[] = [
    { sessionId: 'a', seq: 0, type: 'user/message', time: 10, surface: 'current', text: 'Hello   CAFÉ (v1.0)!' },
    { sessionId: 'a', seq: 1, type: 'user/message', time: 20, surface: 'log-only', text: 'other' },
    { sessionId: 'a', seq: 2, type: 'tool/call', time: 30, surface: 'current', text: 'café' },
  ]
  const filteredE = filterSessionEventDocuments(docs, [
    { kind: 'surface', values: ['current'] },
    { kind: 'text', text: 'café (v1.0)' },
  ])
  const re = compileSessionTextFilter('  CAFÉ   (v1.0) ')
  const blankErr = captureErr(() => compileSessionTextFilter(' \n\u00A0 '))
  emit(id, 2, 'apply_and_compile', {
    filteredSIds: filteredS.map((r: any) => r.header.id),
    filteredESeqs: filteredE.map((d: any) => d.seq),
    reSource: re.source,
    reFlags: re.flags,
    reMatchLower: re.test('un café\t(v1.0)!'),
    reMatchMiss: re.test('un cafe (v1x0)'),
    blankCode: blankErr.code,
  })
  console.log(`CASE_PASS|${id}`)
}

function case4(): void {
  const id = 'case_4_tracing_events_and_lineage'
  const e0: any = { type: 'user/message', seq: 0, time: 1, surfaceOp: 'append', data: { id: 'e0', role: 'user', content: [{ type: 'text', text: 'a' }], source: { kind: 'user' } } }
  const e1: any = { type: 'user/message', seq: 1, time: 2, surfaceOp: { op: 'replace', startSeq: 0, endSeq: 0 }, sourceEventSeqs: [0], data: { id: 'e1', role: 'user', content: [{ type: 'text', text: 'b' }], source: { kind: 'user' } } }
  const e2: any = { type: 'user/message', seq: 2, time: 3, surfaceOp: { op: 'replace', startSeq: 1, endSeq: 1 }, sourceEventSeqs: [1], data: { id: 'e2', role: 'user', content: [{ type: 'text', text: 'c' }], source: { kind: 'user' } } }
  const logs = [e0, e1, e2]
  const evRecs = eventRecords('sid' as any, logs)
  const curEvents = currentSurfaceEvents('sid' as any, logs)
  const t0 = traceEvent('sid' as any, logs, 0 as any)
  const t1 = traceEvent('sid' as any, logs, 1 as any)
  const t2 = traceEvent('sid' as any, logs, 2 as any)
  const missingBeforeSurf = captureErr(() => traceEvent('sid' as any, [{ type: 'turn/start', seq: 9, time: 1, data: { turn: 1 } } as any], 0 as any))
  emit(id, 1, 'trace_event', {
    evSurfaces: evRecs.map((r: any) => r.surface),
    curSeqs: curEvents.map((e: any) => e.seq),
    t0Chain: t0.replacementChain,
    t0ReplacedBy: t0.replacedBy,
    t0Derived: t0.derivedEventSeqs,
    t1Replaced: t1.replacedEventSeqs,
    t1Sources: t1.sourceEventSeqs,
    t2HasReplacedBy: Object.prototype.hasOwnProperty.call(t2, 'replacedBy'),
    missingCode: missingBeforeSurf.code,
  })

  const root = makeRecord('root', 1)
  const childB = makeRecord('child-b', 2, { parentSession: 'root' })
  const childA = makeRecord('child-a', 2, { parentSession: 'root' })
  const grand = makeRecord('grand', 3, { parentSession: 'child-a' })
  const fullTrace: any = traceSession([grand, childB, childA, root], 'child-a' as any)
  const rootTrace: any = traceSession([grand, childB, childA, root], 'root' as any)
  fullTrace.target.header.id = 'mutated'

  const partialTrace: any = traceSession([makeRecord('orphan', 5, { parentSession: 'ghost' })], 'orphan' as any)
  const cycA = makeRecord('x', 1, { parentSession: 'y' })
  const cycB = makeRecord('y', 2, { parentSession: 'x' })
  const cycErr = captureErr(() => traceSession([cycA, cycB], 'x' as any))
  const notFoundErr = captureErr(() => traceSession([root], 'missing' as any))

  emit(id, 2, 'trace_session', {
    complete: fullTrace.complete,
    rootId: fullTrace.root.header.id,
    ancestorIds: fullTrace.ancestors.map((r: any) => r.header.id),
    descendantIds: fullTrace.descendants.map((d: any) => d.session.header.id),
    rootDescIds: rootTrace.descendants.map((d: any) => d.session.header.id),
    origUnmutated: childA.header.id === 'child-a',
    partialComplete: partialTrace.complete,
    unresolvedParentId: partialTrace.unresolvedParentId,
    cycCode: cycErr.code,
    notFoundCode: notFoundErr.code,
  })
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  await case1()
  case2()
  case3()
  case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
