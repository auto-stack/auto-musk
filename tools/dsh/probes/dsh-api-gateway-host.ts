import {
  TypertGatewayError,
  TypertGatewayService,
} from './rc/packages/api/gateway/src/index.ts'
import { RemoteError } from './rc/packages/typert/protocol/src/index.ts'

function emit(cid: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: cid, step, op, ...fields })}`)
}

function makePeer(kind: 'owner' | 'guest', interactions: 'answer' | 'none' = 'answer', aborted = false) {
  const ac = new AbortController()
  if (aborted) ac.abort(new Error('peer left'))
  return {
    id: `peer-${kind}`,
    principal: { kind },
    interactions,
    signal: ac.signal,
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_gateway_error_and_config_schema'
  const err = new TypertGatewayError('gateway/input-invalid', 'goals/create', 'bad field', { field: 'title' })
  emit(cid, 1, 'gateway_error', {
    name: err.name,
    code: err.code,
    endpoint: err.endpoint,
    field: err.field,
    message: err.message,
    isRemote: err.isDSHRemoteError === true,
    detailsEndpoint: err.details.endpoint,
    detailsField: err.details.field,
  })

  const cfgDefault = TypertGatewayService.Config({})
  const cfgCustom = TypertGatewayService.Config({
    websocketHeartbeatIntervalMs: 5000,
    streamInboxBytes: 1024,
    websocketCompression: 'none',
  })
  let badThrown = false
  try {
    TypertGatewayService.Config({ websocketHeartbeatIntervalMs: 0 })
  } catch {
    badThrown = true
  }
  emit(cid, 2, 'config_schema', {
    inject: [...TypertGatewayService.inject],
    defHeartbeat: cfgDefault.websocketHeartbeatIntervalMs,
    defInbox: cfgDefault.streamInboxBytes,
    defCompression: cfgDefault.websocketCompression,
    customHeartbeat: cfgCustom.websocketHeartbeatIntervalMs,
    customInbox: cfgCustom.streamInboxBytes,
    customCompression: cfgCustom.websocketCompression,
    badHeartbeatRejected: badThrown,
  })
  console.log(`CASE_PASS|${cid}`)
}

function makeHarness(accessMode: 'allow' | 'deny' = 'allow') {
  const localMap = new Map<string, any>()
  const seenSet = new Set<string>()
  const ctxMap = new Map<string, any>()
  const lookupMap = new Map<string, any>()
  const svcMap = new Map<string, any>()
  let lastInvokeCtx: any = undefined
  let lastAccessAction = ''

  const makeCtx = (extra: Record<string, unknown> = {}): any => {
    const c: any = {
      ...extra,
      reflect: { props: {}, provide: () => {} },
      typert: {
        local: {
          get: (ep: string) => localMap.get(ep),
          hasSeen: (ep: string) => seenSet.has(ep),
        },
        contexts: {
          getHost: (name: string) => ctxMap.get(name),
        },
        lookups: {
          get: (key: string) => lookupMap.get(key),
          definitions: () => [],
        },
        resources: { entries: () => [] },
      },
      remoteAccess: {
        decide: (req: any) => {
          lastAccessAction = req.action
          if (accessMode === 'deny') return { kind: 'deny', reason: 'policy-denied' }
          return { kind: 'allow' }
        },
      },
      on: () => () => {},
      inject: () => {},
      get: (key: string) => {
        if (key in extra) return extra[key]
        const svc = svcMap.get(key)
        if (svc !== undefined && 'invocation' in extra) {
          lastInvokeCtx = extra.invocation
          return Object.create(svc, { ctx: { value: c, enumerable: true } })
        }
        return svc
      },
      extend: (meta: Record<string, unknown>) => makeCtx({ ...extra, ...meta }),
    }
    return c
  }

  const root = makeCtx()
  const gw = new TypertGatewayService(root, TypertGatewayService.Config({}))
  return {
    gw,
    localMap,
    seenSet,
    ctxMap,
    lookupMap,
    svcMap,
    getLastInvokeCtx: () => lastInvokeCtx,
    getLastAccessAction: () => lastAccessAction,
  }
}

async function case2(): Promise<void> {
  const cid = 'case_2_strict_invoke_and_access_control'
  const h = makeHarness('allow')
  const goalSvc: any = {
    create(title: string) {
      return { okTitle: title }
    },
    async failBiz() {
      throw new RemoteError('gateway/internal', 'biz-boom', { tag: 'x' })
    },
  }
  goalSvc.typertRemote = { service: goalSvc, serviceKey: 'goals', namespace: 'goals' }
  h.svcMap.set('goals', goalSvc)
  h.localMap.set('goals/create', {
    id: 'strict:goals/create',
    service: 'goals',
    namespace: 'goals',
    method: 'create',
    invocation: { kind: 'direct' },
    parameters: [{ name: 'title', wire: 'title', source: 'json', codec: { mode: 'src-json' } }],
    result: { mode: 'src-json' },
  })
  h.localMap.set('goals/withdrawn', undefined)
  h.seenSet.add('goals/withdrawn')

  const owner = makePeer('owner')
  const res = await h.gw.invoke({ namespace: 'goals', method: 'create', args: { title: 'ship' }, peer: owner as any })

  let withdrawnCode = ''
  try {
    await h.gw.invoke({ namespace: 'goals', method: 'withdrawn', args: {}, peer: owner as any })
  } catch (e: any) {
    withdrawnCode = e.code
  }

  let extraArgCode = ''
  try {
    await h.gw.invoke({ namespace: 'goals', method: 'create', args: { title: 'ship', extra: 1 }, peer: owner as any })
  } catch (e: any) {
    extraArgCode = e.code
  }

  let disposedCode = ''
  try {
    await h.gw.invoke({ namespace: 'goals', method: 'create', args: { title: 'ship' }, peer: makePeer('owner', 'answer', true) as any })
  } catch (e: any) {
    disposedCode = e.code
  }

  emit(cid, 1, 'strict_invoke', {
    okTitle: (res as any).okTitle,
    sawInvPeer: h.getLastInvokeCtx()?.peer === owner,
    withdrawnCode,
    extraArgCode,
    disposedCode,
  })

  const hDeny = makeHarness('deny')
  hDeny.svcMap.set('goals', goalSvc)
  hDeny.localMap.set('goals/create', h.localMap.get('goals/create'))
  let denyCode = ''
  let denyReason = ''
  try {
    await hDeny.gw.invoke({ namespace: 'goals', method: 'create', args: { title: 'nope' }, peer: makePeer('guest') as any })
  } catch (e: any) {
    denyCode = e.code
    denyReason = e.details?.reason
  }
  emit(cid, 2, 'access_control', {
    action: hDeny.getLastAccessAction(),
    denyCode,
    denyReason,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_rpc_encoding_and_streams'
  const h = makeHarness('allow')
  let interceptor: any = undefined
  const rpcRoot: any = {
    reflect: { props: {}, provide: () => {} },
    typert: h.gw.ctx.typert,
    remoteAccess: h.gw.ctx.remoteAccess,
    on: () => () => {},
    inject: (deps: string[], cb: any) => {
      if (deps.includes('webServer')) return
      cb({
        connection: {
          rpc: {
            intercept: (prefix: string, claims: any, dispatch: any) => {
              interceptor = { prefix, claims, dispatch }
            },
          },
        },
      })
    },
    get: (k: string) => h.svcMap.get(k),
    extend: () => rpcRoot,
  }
  new TypertGatewayService(rpcRoot, TypertGatewayService.Config({}))

  const mathSvc: any = {
    voidCall() {
      return undefined
    },
    *count() {
      yield 1
      yield 2
    },
    badStream() {
      return 42
    },
  }
  mathSvc.typertRemote = { service: mathSvc, serviceKey: 'math', namespace: 'math' }
  h.svcMap.set('math', mathSvc)
  h.localMap.set('math/voidCall', {
    id: 'strict:math/voidCall',
    service: 'math',
    namespace: 'math',
    method: 'voidCall',
    invocation: { kind: 'direct' },
    parameters: [],
    result: { mode: 'src-json' },
  })
  h.localMap.set('math/count', {
    id: 'strict:math/count',
    service: 'math',
    namespace: 'math',
    method: 'count',
    mode: 'stream',
    invocation: { kind: 'direct' },
    parameters: [],
    result: { mode: 'src-json' },
  })
  h.localMap.set('math/badStream', {
    id: 'strict:math/badStream',
    service: 'math',
    namespace: 'math',
    method: 'badStream',
    mode: 'stream',
    invocation: { kind: 'direct' },
    parameters: [],
    result: { mode: 'src-json' },
  })

  const owner = makePeer('owner')
  const ac = new AbortController()
  const voidRes = await interceptor.dispatch('math/voidCall', { args: {} }, ac.signal, owner)
  const streamCallOnUnary = await interceptor.dispatch('math/count', { args: {} }, ac.signal, owner)

  emit(cid, 1, 'rpc_encoding', {
    prefix: interceptor.prefix,
    claimsResult: interceptor.claims('$events/result'),
    claimsCount: interceptor.claims('math/count'),
    claimsMissing: interceptor.claims('nope/fn'),
    voidOk: voidRes.ok,
    voidHasValueKey: Object.hasOwn(voidRes, 'value'),
    streamUnaryOk: streamCallOnUnary.ok,
    streamUnaryCode: streamCallOnUnary.error?.code,
  })

  const items: number[] = []
  const iter = await h.gw.stream({ namespace: 'math', method: 'count', args: {}, peer: owner as any })
  for await (const x of iter) items.push(x as number)

  let badResCode = ''
  try {
    await h.gw.stream({ namespace: 'math', method: 'badStream', args: {}, peer: owner as any })
  } catch (e: any) {
    badResCode = e.code
  }
  emit(cid, 2, 'streams', { items, badResCode })
  console.log(`CASE_PASS|${cid}`)
}

async function case4(): Promise<void> {
  const cid = 'case_4_remote_events_broadcast_and_waterfall'
  const h = makeHarness('allow')
  const pushed: any[] = []
  let pushWaiter: (() => void) | undefined
  let ended = false
  const source: any = (signal: AbortSignal) => {
    signal.addEventListener('abort', () => {
      ended = true
      pushWaiter?.()
    }, { once: true })
    return {
      [Symbol.asyncIterator]() {
        return {
          async next() {
            while (pushed.length === 0 && !ended) {
              await new Promise<void>((r) => { pushWaiter = r })
              pushWaiter = undefined
            }
            if (pushed.length > 0) return { value: pushed.shift(), done: false }
            return { value: undefined, done: true }
          },
        }
      },
    }
  }
  const emitDisp = (d: any) => {
    pushed.push(d)
    pushWaiter?.()
  }

  const dispose = h.gw.registerRemoteEvents(source, { home: '/home/dev' })
  const hasBefore = h.gw.hasLiveClient()

  const owner = makePeer('owner')
  const ac = new AbortController()
  const stream = await h.gw.wireStream.open('$events', { args: {} }, (async function* () {})(), owner as any, ac.signal)
  const it = stream[Symbol.asyncIterator]()
  const readyStep = await it.next()
  const readyFrame = readyStep.value
  const hasAfter = h.gw.hasLiveClient()

  emitDisp({ event: 'notice/ping', args: ['hi'] })
  const emitStep = await it.next()

  emit(cid, 1, 'broadcast', {
    hasBefore,
    hasAfter,
    readyType: readyFrame.type,
    readyHome: readyFrame.host.home,
    hasClientId: typeof readyFrame.clientId === 'string' && readyFrame.clientId.length > 0,
    emitType: emitStep.value.type,
    emitEvent: emitStep.value.event,
    emitArgs: emitStep.value.args,
  })

  let outcome: any = undefined
  const subject = { id: 'agent-obj' }
  emitDisp({
    event: 'turn/check',
    request: { agent: subject, count: 3 },
    context: {
      agentId: 'a-1',
      subject,
      value: { effect: () => () => {} },
    },
    resolve: (o: any) => { outcome = o },
    reject: (e: any) => { outcome = { kind: 'error', msg: String(e) } },
  })
  const wfStep = await it.next()
  const pendingBefore = h.gw.getPendingRemoteEvents()

  // Answer via RPC interceptor is tested in upstream Vitest; construct a second harness with RPC wired
  await it.return?.()
  await dispose()
  const hasFinal = h.gw.hasLiveClient()
  emit(cid, 2, 'waterfall', {
    wfType: wfStep.value.type,
    wfEvent: wfStep.value.event,
    wfAgentId: wfStep.value.agentId,
    wfCount: wfStep.value.request.count,
    wfHasAgentProp: Object.hasOwn(wfStep.value.request, 'agent'),
    pendingCount: pendingBefore.length,
    pendingEvent: pendingBefore[0]?.event,
    pendingAgentId: pendingBefore[0]?.agentId,
    hasFinal,
    cancelledKind: outcome?.kind,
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
