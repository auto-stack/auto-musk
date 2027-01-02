// Dual-side differential probe for `@deepseek-ai/dsh-client-connection` Batch 2 (PLAN-231).
import { Readable } from 'node:stream'
import { Context } from './rc/vendor/cordis/src/index.ts'
import { DEFAULT_MAX_REQUEST_BODY_BYTES, bridge } from './rc/packages/client/connection/src/http-bridge.ts'
import { BrowserAuth } from './rc/packages/client/connection/src/browser-auth.ts'
import { HostConnectionService } from './rc/packages/client/connection/src/rpc-host.ts'
import { apply, inject, name } from './rc/packages/client/connection/src/index.ts'

function emit(caseId: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...payload })}`)
}

function makeFakeRes(opts?: { returnFalseOnce?: boolean; abortOnFirstWrite?: boolean }): {
  res: any
  state: { status: number; connHdr: string; chunks: string[]; ended: boolean; destroyed: boolean }
  fireClose: () => void
  fireDrain: () => void
} {
  const listeners = new Map<string, Array<() => void>>()
  const state = { status: 0, connHdr: '', chunks: [] as string[], ended: false, destroyed: false }
  let wroteCount = 0
  const fire = (ev: string) => {
    const arr = [...(listeners.get(ev) ?? [])]
    for (const fn of arr) fn()
  }
  const res: any = {
    get destroyed() { return state.destroyed },
    get writableEnded() { return state.ended },
    on(ev: string, fn: () => void) {
      const a = listeners.get(ev) ?? []
      a.push(fn)
      listeners.set(ev, a)
      return res
    },
    once(ev: string, fn: () => void) {
      const wrap = () => {
        res.off(ev, wrap)
        fn()
      }
      return res.on(ev, wrap)
    },
    off(ev: string, fn: () => void) {
      const a = listeners.get(ev) ?? []
      listeners.set(ev, a.filter(x => x !== fn))
      return res
    },
    writeHead(status: number, headers?: Record<string, string>) {
      state.status = status
      if (headers !== undefined && typeof headers['connection'] === 'string') {
        state.connHdr = headers['connection']
      }
    },
    write(chunk: any) {
      wroteCount += 1
      const text = typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8')
      state.chunks.push(text)
      if (opts?.abortOnFirstWrite && wroteCount === 1) {
        fire('close')
      }
      if (opts?.returnFalseOnce && wroteCount === 1) {
        queueMicrotask(() => fire('drain'))
        return false
      }
      return true
    },
    end(body?: string) {
      if (typeof body === 'string') state.chunks.push(body)
      state.ended = true
    },
  }
  return { res, state, fireClose: () => fire('close'), fireDrain: () => fire('drain') }
}

function makeFakeReq(method: string, url: string, headers: Record<string, string>, chunks: string[], unreadStream = false): { req: any; destroyed: () => boolean } {
  let isDestroyed = false
  if (unreadStream) {
    const req: any = new Readable({ read() {} })
    req.method = method
    req.url = url
    req.headers = headers
    const origDestroy = req.destroy.bind(req)
    req.destroy = () => {
      isDestroyed = true
      return origDestroy()
    }
    return { req, destroyed: () => isDestroyed }
  }
  const req: any = Readable.from(chunks.map(c => Buffer.from(c, 'utf8')))
  req.method = method
  req.url = url
  req.headers = headers
  const origDestroy = req.destroy.bind(req)
  req.destroy = () => {
    isDestroyed = true
    return origDestroy()
  }
  return { req, destroyed: () => isDestroyed }
}

function makeAuthCtx(extra?: Record<string, any>): { ctx: any; routes: Map<string, any>; injectItems: any[] } {
  const routes = new Map<string, any>()
  const injectItems: any[] = []
  const ctx = new Context()
  ctx.provide('credentials' as any, {
    async modifyRecord(_k: string, fn: any) {
      const rec = await fn(undefined)
      return rec ?? { kind: 'grant', payload: { version: 1, secret: Buffer.alloc(32, 0x42).toString('base64url') } }
    },
  } as any)
  ctx.provide('webServer' as any, {
    host: '127.0.0.1',
    protocol: 'http:',
    register(route: any) {
      routes.set(route.path, route)
      return () => { routes.delete(route.path) }
    },
  } as any)
  if (extra !== undefined) {
    for (const [k, v] of Object.entries(extra)) {
      ctx.provide(k as any, v)
    }
  }
  return { ctx, routes, injectItems }
}

async function makeBrowserAuth(owner = {}): Promise<BrowserAuth> {
  let rec: any = { kind: 'grant', payload: { version: 1, secret: Buffer.alloc(32, 0x42).toString('base64url') } }
  const store = {
    async modifyRecord(_k: string, fn: any) {
      const next = await fn(rec)
      if (next !== undefined) rec = next
      return rec
    },
  }
  return BrowserAuth.create(owner, store as any, 30)
}

async function case1(): Promise<void> {
  const id = 'case_1_http_bridge_buffered_streaming_backpressure'
  const peer = { id: 'p1', principal: { kind: 'owner' } } as any

  // Declared content-length overflow -> 413
  const r1 = makeFakeReq('POST', '/api/echo', { 'content-length': '20' }, ['{"a":1}'])
  const s1 = makeFakeRes()
  await bridge(r1.req, s1.res, { requestBodyMode: () => 'buffered', fetch: async () => new Response('ok') }, peer, 10)

  // Streamed overflow without content-length -> 413
  const r2 = makeFakeReq('POST', '/api/echo', {}, ['123456', '78901'])
  const s2 = makeFakeRes()
  await bridge(r2.req, s2.res, { requestBodyMode: () => 'buffered', fetch: async () => new Response('ok') }, peer, 10)

  // Normal buffered JSON round-trip
  let gotUrl = ''
  let gotText = ''
  const r3 = makeFakeReq('POST', '/api/echo?x=1', { 'content-type': 'application/json' }, ['{"hi":"ok"}'])
  const s3 = makeFakeRes()
  await bridge(r3.req, s3.res, {
    requestBodyMode: () => 'buffered',
    async fetch(req) {
      gotUrl = req.url
      gotText = await req.text()
      return new Response('{"done":true}', { status: 201, headers: { 'content-type': 'application/json' } })
    },
  }, peer, 1024)

  // Streaming unread request -> connection: close + destroy
  const r4 = makeFakeReq('POST', '/api/upload', {}, [], true)
  const s4 = makeFakeRes()
  await bridge(r4.req, s4.res, {
    requestBodyMode: () => 'streaming',
    fetch: async () => new Response(null, { status: 204 }),
  }, peer, 1024)

  // Backpressure drain + abort drains without writing
  const r5 = makeFakeReq('GET', '/api/stream', {}, [])
  const s5 = makeFakeRes({ returnFalseOnce: true })
  const body5 = new ReadableStream({
    start(ctrl) {
      ctrl.enqueue(new TextEncoder().encode('A'))
      ctrl.enqueue(new TextEncoder().encode('B'))
      ctrl.close()
    },
  })
  await bridge(r5.req, s5.res, {
    requestBodyMode: () => 'buffered',
    fetch: async () => new Response(body5, { status: 200 }),
  }, peer, 1024)

  const r6 = makeFakeReq('GET', '/api/abort', {}, [])
  const s6 = makeFakeRes({ abortOnFirstWrite: true })
  const body6 = new ReadableStream({
    start(ctrl) {
      ctrl.enqueue(new TextEncoder().encode('FIRST'))
      ctrl.enqueue(new TextEncoder().encode('DROPPED'))
      ctrl.close()
    },
  })
  await bridge(r6.req, s6.res, {
    requestBodyMode: () => 'buffered',
    fetch: async () => new Response(body6, { status: 200 }),
  }, peer, 1024)

  emit(id, 1, 'http_bridge', {
    defaultCap: DEFAULT_MAX_REQUEST_BODY_BYTES,
    c1Status: s1.state.status,
    c1Conn: s1.state.connHdr,
    c1Destroyed: r1.destroyed(),
    c2Status: s2.state.status,
    c2Destroyed: r2.destroyed(),
    c3Url: gotUrl,
    c3ReqText: gotText,
    c3Status: s3.state.status,
    c3Body: s3.state.chunks.join(''),
    c4Status: s4.state.status,
    c4Conn: s4.state.connHdr,
    c4Destroyed: r4.destroyed(),
    c5Chunks: s5.state.chunks,
    c6Chunks: s6.state.chunks,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_rpc_host_channels_interceptors_and_binary'
  const h = makeAuthCtx()
  const ba = await makeBrowserAuth(h.ctx.root)
  const svc = new HostConnectionService(h.ctx, [], ba)
  const peer = svc.browserPeer

  // Channel validation
  let badApi = false
  try { svc.rpc.handle('/api', async () => ({ ok: true, value: 1 })) } catch { badApi = true }
  let badSlash = false
  try { svc.rpc.handle('/a/b', async () => ({ ok: true, value: 1 })) } catch { badSlash = true }
  svc.rpc.handle('/rpc', async () => ({ ok: true, value: 1 }))
  await Promise.resolve()
  const rpcMounted = h.routes.has('/rpc')

  // Interceptor validation + duplicate reject
  svc.rpc.intercept('/api', ep => ep.startsWith('demo/'), async (ep, payload) => {
    if (ep === 'demo/boom') throw new Error('kaboom')
    if (ep === 'demo/bin') {
      return {
        ok: true,
        value: { image: null },
        attachments: [{ path: ['image'], bytes: new Uint8Array([1, 2, 3]) }],
      }
    }
    return { ok: true, value: { echo: payload }, attachments: [] }
  })
  let dupInter = false
  try { svc.rpc.intercept('/api', () => true, async () => ({ ok: true, value: 1 })) } catch { dupInter = true }

  const fh = svc.createSharedFetchHandler('/api')
  const r404 = await fh.fetch(new Request('http://127.0.0.1/api/other/x', { method: 'POST' }), peer)
  const r415 = await fh.fetch(new Request('http://127.0.0.1/api/demo/ok', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: '{}' }), peer)
  const r400 = await fh.fetch(new Request('http://127.0.0.1/api/demo/ok', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad' }), peer)
  const rInv = await (await fh.fetch(new Request('http://127.0.0.1/api/demo/ok', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rpcId: 'r9' }) }), peer)).json() as any
  const rMis = await (await fh.fetch(new Request('http://127.0.0.1/api/demo/ok', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'client-request', rpcId: 'r2', method: 'demo/other', payload: null }) }), peer)).json() as any
  const r500 = await fh.fetch(new Request('http://127.0.0.1/api/demo/boom', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'client-request', rpcId: 'r3', method: 'demo/boom', payload: null }) }), peer)
  const rOk = await (await fh.fetch(new Request('http://127.0.0.1/api/demo/ok', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'client-request', rpcId: 'r4', method: 'demo/ok', payload: 42 }) }), peer)).json() as any
  const rBin = await fh.fetch(new Request('http://127.0.0.1/api/demo/bin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'client-request', rpcId: 'r5', method: 'demo/bin', payload: null }) }), peer)
  const fd = await rBin.formData()
  const meta = JSON.parse(String(fd.get('metadata')))
  const partBytes = Array.from(new Uint8Array(await (fd.get('bytes-0') as Blob).arrayBuffer()))

  emit(id, 1, 'rpc_host', {
    badApi,
    badSlash,
    rpcMounted,
    dupInter,
    s404: r404.status,
    s415: r415.status,
    s400: r400.status,
    invRpcId: rInv.rpcId,
    invCode: rInv.result.error.code,
    misMsg: rMis.result.error.message,
    s500: r500.status,
    t500: await r500.text(),
    okHasAttachments: Object.prototype.hasOwnProperty.call(rOk.result, 'attachments'),
    okVal: rOk.result.value,
    binMetaAtts: meta.attachments,
    binBytes: partBytes,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_fetch_routes_and_peer_admission'
  const h = makeAuthCtx()
  const ba = await makeBrowserAuth(h.ctx.root)
  const svc = new HostConnectionService(h.ctx, ['harness.internal'], ba)

  let badPath = false
  try { svc.fetch.register({ path: '/other/x', methods: ['GET'], requestBody: 'buffered', fetch: async () => new Response('ok') }) } catch { badPath = true }
  let emptyMethods = false
  try { svc.fetch.register({ path: '/api/file', methods: [], requestBody: 'buffered', fetch: async () => new Response('ok') }) } catch { emptyMethods = true }
  let dupMethods = false
  try { svc.fetch.register({ path: '/api/file', methods: ['GET', 'GET'], requestBody: 'buffered', fetch: async () => new Response('ok') }) } catch { dupMethods = true }
  svc.fetch.register({ path: '/api/upload', methods: ['POST'], requestBody: 'streaming', fetch: async () => new Response('uploaded', { status: 201 }) })
  let dupRoute = false
  try { svc.fetch.register({ path: '/api/upload', methods: ['POST'], requestBody: 'buffered', fetch: async () => new Response('x') }) } catch { dupRoute = true }

  const fh = svc.createSharedFetchHandler('/api')
  const modePost = fh.requestBodyMode({ method: 'POST', url: new URL('http://127.0.0.1/api/upload') })
  const modeGet = fh.requestBodyMode({ method: 'GET', url: new URL('http://127.0.0.1/api/upload') })
  const ownerResp = await fh.fetch(new Request('http://127.0.0.1/api/upload', { method: 'POST' }), svc.browserPeer)
  const nonOwner = svc.createPeer({ principal: { kind: 'api' } as any })
  const nonOwnerResp = await fh.fetch(new Request('http://127.0.0.1/api/upload', { method: 'POST' }), nonOwner)

  // Peer admission & socket ownership
  const rejUntrusted = svc.requestRejection({ headers: { host: 'evil.example' } })
  const rejUnauth = svc.requestRejection({ headers: { host: '127.0.0.1:3080' } })
  const connRes = makeFakeRes()
  svc.authorizeConnect({ method: 'GET', url: svc.authenticatedUrl('http://127.0.0.1:3080/connect'), headers: { host: '127.0.0.1:3080' } }, connRes.res)
  const apiCookie = connRes.state.connHdr === '' ? '' : ''
  const headersMap: Record<string, string> = {}
  const cRes2 = {
    writeHead(_s: number, hs?: Record<string, string>) {
      if (hs?.['set-cookie']) headersMap['cookie'] = hs['set-cookie'].split(';', 1)[0]!
    },
    end() {},
  }
  svc.authorizeConnect({ method: 'GET', url: svc.authenticatedUrl('http://127.0.0.1:3080/connect'), headers: { host: '127.0.0.1:3080' } }, cRes2)
  const apiReq = { headers: { host: '127.0.0.1:3080', cookie: headersMap['cookie']! } }
  const firstAdm = svc.admitConnection(apiReq)
  const dupAdm = svc.admitConnection(apiReq)
  const rel1 = 'release' in firstAdm ? firstAdm.release() : Promise.resolve()
  const afterRel = svc.requestRejection(apiReq)
  await rel1
  if ('release' in firstAdm) await firstAdm.release()

  emit(id, 1, 'fetch_and_admission', {
    allowsRemote: svc.allowsRemoteAuthorities,
    badPath,
    emptyMethods,
    dupMethods,
    dupRoute,
    modePost,
    modeGet,
    ownerStatus: ownerResp.status,
    nonOwnerStatus: nonOwnerResp.status,
    rejUntrusted,
    rejUnauth,
    firstHasPeer: 'peer' in firstAdm,
    dupRej: 'rejection' in dupAdm ? dupAdm.rejection : 0,
    afterRel,
    apiCookieEmpty: apiCookie === '',
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_plugin_apply_config_and_wiring'
  const hBad = makeAuthCtx()
  let badHostErr = false
  try { await apply(hBad.ctx, { trustedHosts: ['harness.internal/path'] }) } catch { badHostErr = true }

  const hImg = makeAuthCtx({ attachments: { imageLimits: { maxMessageImageBytes: 10 * 1024 * 1024 } } })
  let badImgErr = false
  try { await apply(hImg.ctx, { maxRequestBodyBytes: 1024 }) } catch { badImgErr = true }

  const h = makeAuthCtx()
  await apply(h.ctx, { recovery: { backoffBaseMs: 750 } })
  await Promise.resolve()
  await Promise.resolve()
  h.ctx.emit('webserver/index-inject' as any, h.injectItems)
  const hasApi = h.routes.has('/api')
  const hasConnect = h.routes.has('/connect')
  const conn = h.ctx.get('connection')
  const unauthRes = makeFakeRes()
  await h.routes.get('/api').handler({ method: 'GET', url: '/api/x', headers: { host: '127.0.0.1:3080' } }, unauthRes.res)

  emit(id, 1, 'plugin_apply', {
    pluginName: name,
    pluginInject: inject,
    badHostErr,
    badImgErr,
    hasApi,
    hasConnect,
    injectCount: h.injectItems.length,
    injectName: h.injectItems[0]?.name ?? '',
    injectBase: h.injectItems[0]?.value?.backoffBaseMs ?? 0,
    hasConnSvc: conn !== undefined,
    unauthApiStatus: unauthRes.state.status,
    unauthApiBody: unauthRes.state.chunks.join(''),
  })
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
