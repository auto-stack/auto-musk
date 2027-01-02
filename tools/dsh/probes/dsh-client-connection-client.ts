// Dual-side differential probe for `@deepseek-ai/dsh-client-connection` Batch 3 (PLAN-232).
import { Context } from './rc/vendor/cordis/src/index.ts'
import { randomUuid } from './rc/packages/client/connection/src/client/random-uuid.ts'
import { RpcId, resultOf, transportError } from './rc/packages/client/connection/src/client/api.ts'
import { openConnectionWebSocket } from './rc/packages/client/connection/src/client/socket.ts'
import { createWebConnectionRpc } from './rc/packages/client/connection/src/client/rpc.ts'
import { ConnectionController } from './rc/packages/client/connection/src/client/connection.ts'
import { apply, inject, installConnection } from './rc/packages/client/connection/src/client/index.ts'

function emit(caseId: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...payload })}`)
}

async function flush(n = 8): Promise<void> {
  for (let i = 0; i < n; i++) await Promise.resolve()
}

function makeFakeClock(): {
  install: () => () => void
  fireNext: () => number
  delays: () => number[]
  pending: () => number
} {
  let nextId = 1
  const timers = new Map<number, { delay: number; fn: () => void }>()
  const recorded: number[] = []
  const origSet = globalThis.setTimeout
  const origClear = globalThis.clearTimeout
  const origRand = Math.random
  const install = () => {
    globalThis.setTimeout = ((fn: () => void, ms?: number) => {
      const id = nextId++
      const delay = ms ?? 0
      recorded.push(delay)
      timers.set(id, { delay, fn })
      return id as any
    }) as any
    globalThis.clearTimeout = ((id: any) => { timers.delete(id as number) }) as any
    Math.random = () => 0.5
    return () => {
      globalThis.setTimeout = origSet
      globalThis.clearTimeout = origClear
      Math.random = origRand
    }
  }
  const fireNext = () => {
    let bestId = -1
    let bestDelay = Infinity
    for (const [id, t] of timers.entries()) {
      if (t.delay < bestDelay) {
        bestDelay = t.delay
        bestId = id
      }
    }
    if (bestId < 0) return -1
    const t = timers.get(bestId)!
    timers.delete(bestId)
    t.fn()
    return bestDelay
  }
  return { install, fireNext, delays: () => recorded, pending: () => timers.size }
}

async function case1(): Promise<void> {
  const id = 'case_1_random_uuid_api_and_socket'
  const origCrypto = globalThis.crypto
  const fixedBytes = new Uint8Array([0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0xff, 0x77, 0xff, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0x01])
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: {
      getRandomValues(arr: Uint8Array) {
        arr.set(fixedBytes)
        return arr
      },
    },
  })
  let uuidStr = ''
  try { uuidStr = randomUuid() } finally {
    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: origCrypto })
  }

  const resVal = resultOf({ rpcId: RpcId('r1'), result: { ok: true, value: 7 } })
  const teErr = transportError(new Error('wire down'))
  const teRaw = transportError('raw')

  let missingBaseErr = false
  try { openConnectionWebSocket('/api/remote.mux', () => ({} as any)) } catch { missingBaseErr = true }
  let gotWs = ''
  let gotWss = ''
  let gotDoc = ''
  openConnectionWebSocket('/api/remote.mux', (u) => { gotWs = u; return {} as any }, 'http://host.example/tools/dsh/')
  openConnectionWebSocket('/api/remote.mux', (u) => { gotWss = u; return {} as any }, 'https://host.example/tools/dsh/')
  const origDoc = (globalThis as any).document
  ;(globalThis as any).document = { baseURI: 'https://browser.example/mounted/page.html' }
  try {
    openConnectionWebSocket('/api/remote.mux', (u) => { gotDoc = u; return {} as any })
  } finally {
    if (origDoc === undefined) delete (globalThis as any).document
    else (globalThis as any).document = origDoc
  }

  emit(id, 1, 'uuid_api_socket', {
    uuidStr,
    resOk: resVal.ok,
    resVal: resVal.ok ? resVal.value : 0,
    teErrCode: teErr.ok ? '' : teErr.error.code,
    teErrMsg: teErr.ok ? '' : teErr.error.message,
    teRawMsg: teRaw.ok ? '' : teRaw.error.message,
    missingBaseErr,
    gotWs,
    gotWss,
    gotDoc,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_client_rpc_json_binary_and_open'
  const origCrypto = globalThis.crypto
  const mkFixedCrypto = (last: number) => ({
    getRandomValues(arr: Uint8Array) {
      arr.set([0x10, 0x20, 0x30, 0x40, 0x50, 0x60, 0x40, 0x70, 0x80, 0x90, 0xa0, 0xb0, 0xc0, 0xd0, 0xe0, last])
      return arr
    },
  })
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: mkFixedCrypto(0x01) })

  try {
    let lastRoute = ''
    let lastMethod = ''
    let lastBody = ''
    const rpcNoOpen = createWebConnectionRpc(async (input, init) => {
      lastRoute = String(input)
      lastMethod = init.method ?? ''
      lastBody = String(init.body ?? '')
      const parsed = JSON.parse(lastBody)
      if (parsed.method === 'demo/http500') return new Response('boom', { status: 500 })
      if (parsed.method === 'demo/mismatch') {
        return new Response(JSON.stringify({ type: 'server-response', rpcId: 'wrong-id', result: { ok: true, value: 1 } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      if (parsed.method === 'demo/fail') {
        return new Response(JSON.stringify({ type: 'server-response', rpcId: parsed.rpcId, result: { ok: false, error: { code: 'e/bad', message: 'nope', details: { k: 1 } } } }), {
          status: 200,
          headers: { 'content-type': 'application/json; charset=utf-8' },
        })
      }
      if (parsed.method === 'demo/bin') {
        const fd = new FormData()
        fd.set('metadata', JSON.stringify({
          type: 'server-response',
          rpcId: parsed.rpcId,
          result: { ok: true, value: { img: null, arr: [null] } },
          attachments: [
            { path: ['img'], codec: 'bytes', part: 'p0' },
            { path: ['arr', 0], codec: 'bytes', part: 'p1' },
          ],
        }))
        fd.set('p0', new Blob([new Uint8Array([1, 2, 3])]))
        fd.set('p1', new Blob([new Uint8Array([4, 5])]))
        return new Response(fd, { status: 200 })
      }
      if (parsed.method === 'demo/bin-nonnull') {
        const fd = new FormData()
        fd.set('metadata', JSON.stringify({
          type: 'server-response',
          rpcId: parsed.rpcId,
          result: { ok: true, value: { img: 99 } },
          attachments: [{ path: ['img'], codec: 'bytes', part: 'p0' }],
        }))
        fd.set('p0', new Blob([new Uint8Array([1])]))
        return new Response(fd, { status: 200 })
      }
      if (parsed.method === 'demo/bin-extra') {
        const fd = new FormData()
        fd.set('metadata', JSON.stringify({
          type: 'server-response',
          rpcId: parsed.rpcId,
          result: { ok: true, value: { img: null } },
          attachments: [{ path: ['img'], codec: 'bytes', part: 'p0' }],
        }))
        fd.set('p0', new Blob([new Uint8Array([1])]))
        fd.set('extra', new Blob([new Uint8Array([2])]))
        return new Response(fd, { status: 200 })
      }
      return new Response(JSON.stringify({ type: 'server-response', rpcId: parsed.rpcId, result: { ok: true, value: { echo: parsed.payload } } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    })

    let badChan = false
    try { await rpcNoOpen.call('/a/b', 'x', null) } catch { badChan = true }
    let badEp = false
    try { await rpcNoOpen.call('/api', 'a/../b', null) } catch { badEp = true }
    const okRes = await rpcNoOpen.call('/api', 'demo/ok', 42)
    const sentRoute = lastRoute
    const sentMethod = lastMethod
    const failRes = await rpcNoOpen.call('/api', 'demo/fail', null)
    let httpErr = false
    try { await rpcNoOpen.call('/api', 'demo/http500', null) } catch { httpErr = true }
    let misErr = false
    try { await rpcNoOpen.call('/api', 'demo/mismatch', null) } catch { misErr = true }
    const ac = new AbortController()
    ac.abort(new Error('stopped'))
    let abortErr = false
    try { await rpcNoOpen.call('/api', 'demo/ok', 1, ac.signal) } catch { abortErr = true }
    const binRes: any = await rpcNoOpen.call('/api', 'demo/bin', null)
    let nonNullErr = false
    try { await rpcNoOpen.call('/api', 'demo/bin-nonnull', null) } catch { nonNullErr = true }
    let extraErr = false
    try { await rpcNoOpen.call('/api', 'demo/bin-extra', null) } catch { extraErr = true }

    const hasOpenWhenOmitted = typeof rpcNoOpen.open === 'function'
    let openedEp = ''
    const rpcWithOpen = createWebConnectionRpc(undefined, (ep) => {
      openedEp = ep
      return (async function* () {})()
    })
    let badOpenChan = false
    try { rpcWithOpen.open!('/other', 'x', null, new AbortController().signal) } catch { badOpenChan = true }
    rpcWithOpen.open!('/api', 'stream/echo', null, new AbortController().signal)

    emit(id, 1, 'client_rpc', {
      badChan,
      badEp,
      sentRoute,
      sentMethod,
      okVal: okRes.ok ? (okRes.value as any).echo : 0,
      failCode: failRes.ok ? '' : failRes.error.code,
      failMsg: failRes.ok ? '' : failRes.error.message,
      httpErr,
      misErr,
      abortErr,
      binImg: Array.from(binRes.value.img as Uint8Array),
      binArr0: Array.from(binRes.value.arr[0] as Uint8Array),
      nonNullErr,
      extraErr,
      hasOpenWhenOmitted,
      badOpenChan,
      openedEp,
    })
    console.log(`CASE_PASS|${id}`)
  } finally {
    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: origCrypto })
  }
}

async function case3(): Promise<void> {
  const id = 'case_3_connection_controller_recovery_and_timers'
  const clock = makeFakeClock()
  const restore = clock.install()
  const origWarn = console.warn
  const origErr = console.error
  const warns: string[] = []
  const errs: string[] = []
  console.warn = (m: any) => { warns.push(String(m)) }
  console.error = (m: any) => { errs.push(String(m)) }
  try {
    const states: string[] = []
    const hosts: string[] = []
    let reconnects = 0
    let genCount = 0
    const ends: Array<() => void> = []
    const abortedFlags: boolean[] = []
    const ctrl = new ConnectionController(
      async (signal, ready) => {
        const idx = genCount++
        signal.addEventListener('abort', () => { abortedFlags[idx] = true }, { once: true })
        abortedFlags[idx] = false
        if (idx === 0) {
          ready({ home: '/h1' })
          ready({ home: '/ignored' })
        } else if (idx === 2) {
          ready({ home: '/h3' })
        }
        await new Promise<void>((resolve) => {
          ends[idx] = resolve
          signal.addEventListener('abort', () => resolve(), { once: true })
        })
      },
      {
        onStateChange: (s) => {
          states.push(s)
          if (s === 'connected' && hosts.length === 0) throw new Error('sink boom')
        },
        onConnected: (h) => { hosts.push(h.home) },
        onReconnectRequested: () => { reconnects += 1 },
      },
      { backoffBaseMs: 100, backoffFactor: 2, backoffMaxMs: 500, generationReadyWarnMs: 50, generationReadyTimeoutMs: 200 },
    )
    ctrl.start()
    ctrl.start() // idempotent
    await flush()
    // Gen 0 connected, sink threw but isolated; end gen 0 to trigger attempt 1 (backoff 75ms)
    ends[0]!()
    await flush()
    const dBackoff1 = clock.fireNext()
    await flush()
    // Gen 1 never calls ready -> warning at 50ms, timeout at 200ms
    const dWarn = clock.fireNext()
    const dTimeout = clock.fireNext()
    await flush()
    // Now backoff sleep at attempt 2: cap=200, random=0.5 -> 150ms
    const dBackoff = clock.fireNext()
    await flush()
    // Gen 2 connected; go offline -> disconnected; go online -> connecting
    ctrl.setNetworkAvailable(false)
    await flush()
    ctrl.setNetworkAvailable(true)
    await flush()
    ctrl.stop()
    await flush()

    emit(id, 1, 'controller_recovery', {
      genCount,
      states,
      hosts,
      reconnects,
      dBackoff1,
      dWarn,
      dTimeout,
      dBackoff,
      warnCount: warns.length,
      errCount: errs.length,
      abortedGen1: abortedFlags[1] === true,
      abortedGen2: abortedFlags[2] === true,
      pendingAfterStop: clock.pending(),
    })
    console.log(`CASE_PASS|${id}`)
  } finally {
    console.warn = origWarn
    console.error = origErr
    restore()
  }
}

async function case4(): Promise<void> {
  const id = 'case_4_install_connection_and_apply'
  const origWin = (globalThis as any).window
  const origLoc = (globalThis as any).location
  const origTr = (globalThis as any).__DSH_TRANSPORT__
  const origRec = (globalThis as any).__DSH_CONNECTION_RECOVERY__
  const origErr = console.error
  const errs: string[] = []
  console.error = (m: any) => { errs.push(String(m)) }

  try {
    const netListeners = new Map<string, () => void>()
    ;(globalThis as any).window = {
      navigator: { onLine: true },
      addEventListener(ev: string, fn: () => void) { netListeners.set(ev, fn) },
      removeEventListener(ev: string) { netListeners.delete(ev) },
    }
    const ctx1 = new Context()
    installConnection(ctx1, { location: { hostname: '127.0.0.1' } })
    const c1 = (ctx1 as any).get('connection')
    const genSnaps: Array<number | null> = []
    const stSnaps: Array<string | null> = []
    const unsubGen = c1.generation.subscribe(() => { genSnaps.push(c1.generation.getSnapshot()?.id ?? null) })
    const unsubGenBad = c1.generation.subscribe(() => { throw new Error('listener boom') })
    const unsubSt = c1.state.subscribe(() => { stSnaps.push(c1.state.getSnapshot() ?? null) })

    let startNoSrcErr = false
    try { c1.start({}) } catch { startNoSrcErr = true }
    const unreg1 = c1.registerGenerationSource(async (signal: AbortSignal, ready: (h: { home: string }) => void) => {
      ready({ home: '/home/u' })
      await new Promise<void>((resolve) => {
        signal.addEventListener('abort', () => resolve(), { once: true })
      })
    })
    let dupSrcErr = false
    try { c1.registerGenerationSource(async () => {}) } catch { dupSrcErr = true }
    const loop1 = c1.start({})
    let dupStartErr = false
    try { c1.start({}) } catch { dupStartErr = true }
    await flush()
    const hasNetListeners = netListeners.has('online') && netListeners.has('offline')
    netListeners.get('offline')?.()
    await flush()
    netListeners.get('online')?.()
    await flush()
    loop1.stop()
    unreg1()
    unsubGen()
    unsubGenBad()
    unsubSt()
    const netListenersCleared = !netListeners.has('online') && !netListeners.has('offline')

    const ctx2 = new Context()
    installConnection(ctx2, { location: { hostname: 'remote.example' }, transport: { ownsHost: true } })
    const c2 = (ctx2 as any).get('connection')
    const ctx3 = new Context()
    installConnection(ctx3, { location: { hostname: 'remote.example' } })
    const c3 = (ctx3 as any).get('connection')
    const ctx4 = new Context()
    delete (globalThis as any).location
    delete (globalThis as any).__DSH_TRANSPORT__
    delete (globalThis as any).__DSH_CONNECTION_RECOVERY__
    apply(ctx4)
    const c4 = (ctx4 as any).get('connection')

    emit(id, 1, 'install_and_apply', {
      clientInject: inject,
      c1Interactions: c1.interactions,
      c1Loopback: c1.isLoopback,
      c2Loopback: c2.isLoopback,
      c3Loopback: c3.isLoopback,
      c4Interactions: c4.interactions,
      c4Loopback: c4.isLoopback,
      startNoSrcErr,
      dupSrcErr,
      dupStartErr,
      genSnaps,
      stSnaps,
      errCount: errs.length,
      hasNetListeners,
      netListenersCleared,
    })
    console.log(`CASE_PASS|${id}`)
  } finally {
    console.error = origErr
    if (origWin === undefined) delete (globalThis as any).window
    else (globalThis as any).window = origWin
    if (origLoc === undefined) delete (globalThis as any).location
    else (globalThis as any).location = origLoc
    if (origTr === undefined) delete (globalThis as any).__DSH_TRANSPORT__
    else (globalThis as any).__DSH_TRANSPORT__ = origTr
    if (origRec === undefined) delete (globalThis as any).__DSH_CONNECTION_RECOVERY__
    else (globalThis as any).__DSH_CONNECTION_RECOVERY__ = origRec
  }
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
