// Behavioral trace probe for PLAN-201 (`@deepseek-ai/dsh-api-gateway` core slice 1/3).
import {
  REMOTE_EVENT_RESULT_ENDPOINT,
  REMOTE_EVENT_STREAM_ENDPOINT,
  REMOTE_EVENT_STREAM_PAYLOAD,
  REMOTE_EVENT_STREAM_READY,
  REMOTE_STREAM_MUX_PATH,
  isRemoteEventAgentId,
  isRemoteEventClientId,
  isRemoteEventId,
  parseRemoteEventResult,
  parseRemoteStreamClientMessage,
  parseRemoteStreamServerMessage,
  projectRemoteEventRejection,
  projectRemoteEventRequest,
  restoreRemoteEventRejection,
} from './rc/packages/api/gateway/src/stream-protocol.ts'
import { callResources, eventResources } from './rc/packages/api/gateway/src/access.ts'
import { rejectRemoteStreamUpgrade } from './rc/packages/api/gateway/src/stream-server.ts'
import type { Duplex } from 'node:stream'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function errMsg(fn: () => unknown): string | null {
  try {
    fn()
    return null
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_stream_protocol_frames_and_guards'
  emit(cid, 1, 'constants', {
    muxPath: REMOTE_STREAM_MUX_PATH,
    evStream: REMOTE_EVENT_STREAM_ENDPOINT,
    evResult: REMOTE_EVENT_RESULT_ENDPOINT,
    payload: REMOTE_EVENT_STREAM_PAYLOAD,
    ready: REMOTE_EVENT_STREAM_READY,
    idOk: isRemoteEventId('e1'),
    idBad: isRemoteEventId(''),
    clientOk: isRemoteEventClientId('c1'),
    agentBad: isRemoteEventAgentId(123),
  })
  const openMsg = parseRemoteStreamClientMessage('{"type":"open","streamId":"s1","endpoint":"ns/fn","payload":{"a":1}}')
  const itemNoVal = parseRemoteStreamClientMessage('{"type":"item","streamId":"s1"}')
  const srvErr = parseRemoteStreamServerMessage('{"type":"error","streamId":"s1","error":{"code":"gateway/protocol","message":"bad","details":{}}}')
  emit(cid, 2, 'frames', {
    openType: openMsg.type,
    openEp: openMsg.type === 'open' ? openMsg.endpoint : '',
    itemNoValType: itemNoVal.type,
    srvErrCode: srvErr.type === 'error' ? srvErr.error.code : '',
    badJson: errMsg(() => parseRemoteStreamClientMessage('{oops')),
    nonObj: errMsg(() => parseRemoteStreamClientMessage('[]')),
    emptyEp: errMsg(() => parseRemoteStreamClientMessage('{"type":"open","streamId":"s1","endpoint":"","payload":{}}')),
    badSrvErr: errMsg(() => parseRemoteStreamServerMessage('{"type":"error","streamId":"s1","error":{"code":1,"message":"bad","details":{}}}')),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_remote_event_protocol_and_projection'
  const rNext = parseRemoteEventResult({ clientId: 'c1', eventId: 'e1', outcome: { kind: 'next' } })
  const rVal = parseRemoteEventResult({ clientId: 'c1', eventId: 'e1', outcome: { kind: 'result', value: { ok: true } } })
  const rRej = parseRemoteEventResult({
    clientId: 'c1',
    eventId: 'e1',
    outcome: { kind: 'rejected', error: { name: 'CustomErr', message: 'denied', code: 'E_DENY', details: { n: 2 } } },
  })
  emit(cid, 1, 'results', {
    nextKind: rNext.outcome.kind,
    valKind: rVal.outcome.kind,
    rejCode: rRej.outcome.kind === 'rejected' ? rRej.outcome.error.code : null,
    badRes: errMsg(() => parseRemoteEventResult({ clientId: '', eventId: 'e1', outcome: { kind: 'next' } })),
    badRejExtra: errMsg(() => parseRemoteEventResult({
      clientId: 'c1',
      eventId: 'e1',
      outcome: { kind: 'rejected', error: { name: 'E', message: 'm', extra: 1 } },
    })),
  })
  const agent = { id: 'a1' }
  const ac = new AbortController()
  const proj = projectRemoteEventRequest({ agent, signal: ac.signal, text: 'hi' }, agent)
  const rawErr = Object.assign(new Error('boom'), { name: 'BoomError', code: 'E_BOOM', details: { x: 7 } })
  const rejObj = projectRemoteEventRejection(rawErr)
  const restored = restoreRemoteEventRejection(rejObj) as Error & { code?: string; details?: unknown }
  const symReq: Record<PropertyKey, unknown> = { agent, ok: true, [Symbol('s')]: 1 }
  emit(cid, 2, 'projection', {
    nullProto: Object.getPrototypeOf(proj.request) === null,
    hasAgent: Object.hasOwn(proj.request, 'agent'),
    hasSignal: proj.signal === ac.signal,
    text: proj.request.text,
    wrongAgent: errMsg(() => projectRemoteEventRequest({ agent: { id: 'a2' } }, agent)),
    symRejected: errMsg(() => projectRemoteEventRequest(symReq, agent)),
    restoredName: restored.name,
    restoredCode: restored.code ?? null,
    restoredMsg: restored.message,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_access_call_and_event_resources'
  const typert = {
    resources: {
      entries: () => [
        { kind: 'session', field: 'sessionId' },
        { kind: 'workspace', resolve: ({ args }: { args: Record<string, unknown> }) => args.ws },
      ],
    },
    contexts: { getHost: (name: string) => name === 'agent' ? { resource: 'agent' } : undefined },
    lookups: { get: (name: string) => name === 'sessionById' ? { resource: 'session' } : undefined },
  }
  const ac = new AbortController()
  const res1 = callResources(
    typert as never,
    { workspace: (_a: unknown, _b: unknown, sig: unknown) => sig === ac.signal ? 'ws-override' : 'bad' },
    {
      invocation: { kind: 'context', context: 'agent', wire: 'agentId' },
      parameters: [
        { wire: 'req', lookup: undefined },
        { wire: 'ws', lookup: undefined },
      ],
      cancellation: 'signal',
    } as never,
    { agentId: 'ag-1', req: { sessionId: 's-1' }, ws: 'ws-default' },
    ac.signal,
  )
  const resGlobal = callResources(
    { resources: { entries: () => [] }, contexts: { getHost: () => undefined }, lookups: { get: () => undefined } } as never,
    undefined,
    { invocation: { kind: 'service' }, parameters: [] } as never,
    {},
    ac.signal,
  )
  const resBad = callResources(
    typert as never,
    { session: () => [] },
    { invocation: { kind: 'service' }, parameters: [{ wire: 'ws' }] } as never,
    { ws: 'w1' },
    ac.signal,
  )
  emit(cid, 1, 'call_resources', {
    res1,
    resGlobal,
    resBadIsUndef: resBad === undefined,
  })
  const evGlobal = eventResources(undefined, ['x'])
  const evOk = eventResources({ session: (s: unknown) => s }, ['s-9'])
  const evUndef = eventResources({ session: () => undefined }, ['s-9'])
  emit(cid, 2, 'event_resources', {
    evGlobal,
    evOk,
    evUndefIsUndef: evUndef === undefined,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case4(): Promise<void> {
  const cid = 'case_4_stream_server_upgrade_rejections'
  const capture = (status: 401 | 403 | 409): string => {
    let out = ''
    const sock = { end: (chunk: string) => { out += chunk } } as unknown as Duplex
    rejectRemoteStreamUpgrade(sock, status)
    return out
  }
  emit(cid, 1, 'reject_http', {
    r401: capture(401),
    r403: capture(403),
    r409: capture(409),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
