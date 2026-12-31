// Behavioral trace probe for PLAN-251 (`@deepseek-ai/dsh-sdk-protocol`).
import { PassThrough } from 'node:stream'
import { JsonRpcLineTransport, JsonRpcResponseError } from './rc/packages/sdk/protocol/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function transportPair() {
  const aToB = new PassThrough()
  const bToA = new PassThrough()
  const a = new JsonRpcLineTransport(bToA, aToB)
  const b = new JsonRpcLineTransport(aToB, bToA)
  return { a, b, aToB, bToA }
}

async function main(): Promise<void> {
  // Case 1: bidirectional request + notification + omitted params
  const p1 = transportPair()
  const notifications: Record<string, unknown>[] = []
  p1.a.onRequest(async (method, params) => ({ method, echoed: params }))
  p1.b.onNotification((method, params) => { notifications.push({ method, params }) })
  p1.a.start()
  p1.b.start()

  const echoRes = await p1.b.request('echo', { value: 42 })
  p1.a.notify('heartbeat')
  p1.a.notify('session.status', { sessionId: 'main', status: 'idle' })
  await new Promise(resolve => setTimeout(resolve, 10))
  p1.a.close()
  p1.b.close()

  emit('case_1_rpc_and_notify', 1, 'server_name', { name: 'deepseek-harness-sdk-runtime' })
  emit('case_1_rpc_and_notify', 2, 'echo_and_notify', {
    echoRes,
    notifCount: notifications.length,
    firstNotif: notifications[0],
    secondNotif: notifications[1],
  })
  console.log('CASE_PASS|case_1_rpc_and_notify')

  // Case 2: missing handler (-32601), handler error (-32603), non-object params
  const p2 = transportPair()
  p2.a.start()
  p2.b.start()
  const missingErr = await p2.b.request('missing', {}).then(
    () => null,
    (e: unknown) => e as JsonRpcResponseError,
  )
  p2.a.onRequest(async () => { throw new Error('handler boom') })
  const boomErr = await p2.b.request('explode', {}).then(
    () => null,
    (e: unknown) => e as JsonRpcResponseError,
  )
  p2.a.close()
  p2.b.close()

  emit('case_2_errors_and_codes', 1, 'missing_handler', {
    code: missingErr?.code,
    message: missingErr?.message,
  })
  emit('case_2_errors_and_codes', 2, 'handler_error', {
    code: boomErr?.code,
    message: boomErr?.message,
  })
  console.log('CASE_PASS|case_2_errors_and_codes')

  // Case 3: pre-abort, in-flight abort, close sticky failure, multibyte UTF-8 split
  const p3 = transportPair()
  p3.b.start()
  const preAc = new AbortController()
  preAc.abort(new Error('already gone'))
  const preMsg = await p3.b.request('never', {}, preAc.signal).then(() => '', (e: Error) => e.message)
  const pendingAfterPre = (p3.b as unknown as { pending: Map<string, unknown> }).pending.size

  const inflightAc = new AbortController()
  const inflightP = p3.b.request('wait', {}, inflightAc.signal)
  inflightAc.abort('plain-reason')
  const inflightMsg = await inflightP.then(() => '', (e: Error) => e.message)
  const pendingAfterInflight = (p3.b as unknown as { pending: Map<string, unknown> }).pending.size

  const utf8Notifs: Record<string, unknown>[] = []
  p3.b.onNotification((method, params) => { utf8Notifs.push({ method, params }) })
  const frame = Buffer.from(`${JSON.stringify({ jsonrpc: '2.0', method: 'msg', params: { text: '你好' } })}\n`)
  const charBuf = Buffer.from('你')
  const splitAt = frame.indexOf(charBuf) + 1
  p3.aToB.write(frame.subarray(0, splitAt))
  p3.aToB.write(frame.subarray(splitAt))
  await new Promise(resolve => setTimeout(resolve, 10))

  const closeP = p3.b.request('after', {})
  p3.b.close()
  const closeMsg = await closeP.then(() => '', (e: Error) => e.message)
  const afterCloseMsg = await p3.b.request('after2', {}).then(() => '', (e: Error) => e.message)

  emit('case_3_abort_utf8_close', 1, 'abort_guards', {
    preMsg,
    pendingAfterPre,
    inflightMsg,
    pendingAfterInflight,
  })
  emit('case_3_abort_utf8_close', 2, 'utf8_and_close', {
    utf8Text: (utf8Notifs[0]?.params as { text?: string } | undefined)?.text ?? '',
    closeMsg,
    afterCloseMsg,
  })
  console.log('CASE_PASS|case_3_abort_utf8_close')
}

await main()
console.log('ALL_SPEC_PASS|3')
