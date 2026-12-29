import { Context } from './rc/vendor/cordis/src/index.ts'
import {
  RemoteError,
  typertOwnedValue,
} from './rc/packages/typert/protocol/src/index.ts'
import {
  apply,
  cancelledFailure,
  carrierFailure,
  inject,
  isRemoteFailure,
} from './rc/packages/api/gateway/src/client/index.ts'
import { ClientRemoteEvents } from './rc/packages/api/gateway/src/client/remote-events.ts'
import { RemoteStreamCarrierError } from './rc/packages/api/gateway/src/client/stream-client.ts'

function emit(cid: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: cid, step, op, ...fields })}`)
}

async function flush(): Promise<void> {
  for (let i = 0; i < 16; i += 1) await Promise.resolve()
}

function makeStrictCodec(decode?: (v: unknown) => unknown) {
  return {
    mode: 'strict' as const,
    encode: (v: unknown) => v,
    decode: decode ?? ((v: unknown) => v),
  }
}

function makeConn(opts: {
  interactions: 'none' | 'answer'
  home?: string | undefined
  isLoopback?: boolean
  rpcCall?: (channel: string, endpoint: string, payload: unknown, signal: AbortSignal) => Promise<unknown>
  rpcOpen?: (channel: string, endpoint: string, payload: unknown, signal: AbortSignal, uplink?: AsyncIterable<unknown>) => AsyncIterable<unknown>
}) {
  let home = opts.home
  let startCalls = 0
  let stopCalls = 0
  let genSource: ((signal: AbortSignal, ready: (h: { home: string }) => void) => Promise<void>) | undefined
  const conn = {
    interactions: opts.interactions,
    isLoopback: opts.isLoopback ?? true,
    generation: {
      getSnapshot: () => (home === undefined ? undefined : { host: { home } }),
    },
    setHome: (h: string | undefined) => { home = h },
    openWebSocket: () => { throw new Error('unexpected ws') },
    registerGenerationSource: (src: typeof genSource) => {
      genSource = src
      return () => { genSource = undefined }
    },
    getGenSource: () => genSource,
    start: () => {
      startCalls += 1
      return { stop: () => { stopCalls += 1 } }
    },
    getCounts: () => ({ startCalls, stopCalls }),
    rpc: {
      call: opts.rpcCall ?? (async () => ({ ok: true, value: null })),
      ...(opts.rpcOpen ? { open: opts.rpcOpen } : {}),
    },
  }
  return conn
}

function makeTypertStub(adapters?: Record<string, { identity?: (ctx: unknown) => unknown; resolve?: (id: string) => unknown }>) {
  const registered: string[] = []
  return {
    registered,
    remotes: {
      register: (c: { package: string }) => {
        registered.push(c.package)
        return () => {
          const idx = registered.lastIndexOf(c.package)
          if (idx >= 0) registered.splice(idx, 1)
        }
      },
    },
    contexts: {
      getClient: (name: string) => adapters?.[name],
    },
  }
}

async function catchMsg(fn: () => unknown): Promise<string> {
  try {
    await fn()
    return 'NO_ERR'
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_helpers_and_host_facts'
  const cfErr = carrierFailure('probe/ping', new Error('offline'))
  const cfStr = carrierFailure('probe/ping', 'boom')
  const cause = new Error('aborted by caller')
  const xc = cancelledFailure('probe/ping', cause)
  const re = new RemoteError('gateway/internal', 'x', {})
  emit(cid, 1, 'helpers', {
    inject,
    cfErrOk: cfErr.ok,
    cfErrCode: cfErr.error.code,
    cfErrMsg: cfErr.error.message,
    cfStrMsg: cfStr.error.message,
    xcCode: xc.error.code,
    xcMsg: xc.error.message,
    xcHasCause: (xc.error as { cause?: unknown }).cause === cause,
    isReTrue: isRemoteFailure(re),
    isReFalsePlain: isRemoteFailure(new Error('nope')),
    isReFalseStr: isRemoteFailure('nope'),
  })

  const ctx = new Context()
  const conn = makeConn({
    interactions: 'none',
    home: '/h1',
    isLoopback: true,
    rpcOpen: async function *() {},
  })
  ctx.provide('connection', conn as never)
  ctx.provide('typert', makeTypertStub() as never)
  const fiber = ctx.plugin({ name: 'gw-client', apply })
  await fiber

  const remote = (ctx as unknown as { remote: Record<string, unknown> }).remote
  const h1 = remote.$host
  const h2 = remote.$host
  conn.setHome('/h2')
  const h3 = remote.$host
  const streamErr = await catchMsg(() => (remote.$stream as (o: unknown) => unknown)({}))
  const onErr = await catchMsg(() => (remote.$on as (e: string, l: unknown) => unknown)('ev', () => {}))
  await fiber.dispose()

  emit(cid, 2, 'host_facts', {
    h1,
    sameRef12: h1 === h2,
    h3,
    sameRef23: h2 === h3,
    streamErr,
    onErr,
    startCalls: conn.getCounts().startCalls,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_mount_invoke_and_errors'
  const calls: { ep: string; keys: string[]; nullProto: boolean; args: Record<string, unknown> }[] = []
  let nextResp: { kind: 'ok'; value: unknown } | { kind: 'err'; error: { code: string; message: string; details: object } } | { kind: 'throw'; err: unknown } = { kind: 'ok', value: { ref: 'g1' } }

  const ctx = new Context()
  const conn = makeConn({
    interactions: 'answer',
    home: '/host',
    rpcOpen: async function *() {},
    rpcCall: async (_ch, ep, payload, signal) => {
      const args = (payload as { args: Record<string, unknown> }).args
      calls.push({
        ep,
        keys: Object.keys(args),
        nullProto: Object.getPrototypeOf(args) === null,
        args: { ...args },
      })
      if (nextResp.kind === 'throw') throw nextResp.err
      if (nextResp.kind === 'err') return { ok: false, error: nextResp.error }
      if (signal.aborted) throw new Error('late')
      return { ok: true, value: nextResp.value }
    },
  })
  const FIXTURE_ID = Symbol.for('dsh.probe.fixtureId')
  const typert = makeTypertStub({
    fixture: {
      identity: (c) => (c as Record<symbol, string | undefined>)[FIXTURE_ID],
    },
  })
  ctx.provide('connection', conn as never)
  ctx.provide('typert', typert as never)
  const fiber = ctx.plugin({ name: 'gw-client', apply })
  await fiber

  const remote = (ctx as unknown as { remote: { $mount: (c: unknown) => Promise<() => Promise<void>> } }).remote
  const nonStrictErr = await catchMsg(() => remote.$mount({
    package: 'bad-strict',
    descriptors: [{
      namespace: 'probe',
      method: 'bad',
      invocation: { kind: 'direct' },
      parameters: [{ name: 'x', wire: 'x', source: 'arg', codec: { mode: 'open' } }],
      result: { mode: 'open' },
    }],
  }))
  const badScopeErr = await catchMsg(() => remote.$mount({
    package: 'bad-scope',
    descriptors: [{
      namespace: 'probe',
      method: 'bad',
      invocation: { kind: 'direct' },
      scope: { context: 'fixture', wire: 'missingId' },
      parameters: [{ name: 'x', wire: 'x', source: 'arg', codec: makeStrictCodec() }],
      result: { mode: 'open' },
    }],
  }))
  const clashSelfErr = await catchMsg(() => remote.$mount({
    package: 'clash-self',
    descriptors: [{
      namespace: '$host',
      method: 'get',
      invocation: { kind: 'direct' },
      parameters: [],
      result: { mode: 'open' },
    }],
  }))
  const reservedErr = await catchMsg(() => remote.$mount({
    package: 'reserved',
    descriptors: [{
      namespace: 'probe',
      method: 'empty',
      invocation: { kind: 'direct' },
      parameters: [],
      result: { mode: 'open' },
    }],
  }))

  const dispose = await remote.$mount({
    package: 'pkg-a',
    descriptors: [
      {
        namespace: 'probe',
        method: 'create',
        invocation: { kind: 'direct' },
        cancellation: { mode: 'signal' },
        scope: { context: 'fixture', wire: 'agentId' },
        parameters: [
          { name: 'agentId', wire: 'agentId', source: 'lookup', lookup: 'fixture', codec: makeStrictCodec() },
          { name: 'opt', wire: 'opt', source: 'arg', codec: makeStrictCodec() },
        ],
        result: { mode: 'strict', decode: (v: unknown) => ({ ...(v as Record<string, unknown>), decoded: true }) },
      },
    ],
  })

  const nsSvc = (ctx as unknown as Record<string, Record<string, (...a: unknown[]) => Promise<{ ok: boolean; value?: unknown; error?: { code: string; message: string } }>>>)['remote.probe']!
  const dupErr = await catchMsg(() => remote.$mount({
    package: 'pkg-dup',
    descriptors: [{
      namespace: 'probe',
      method: 'create',
      invocation: { kind: 'direct' },
      parameters: [],
      result: { mode: 'open' },
    }],
  }))

  const directRes = await nsSvc.create!('a1', undefined)
  nextResp = { kind: 'err', error: { code: 'future/unknown', message: 'newer host', details: { n: 1 } } }
  const unknownErrRes = await nsSvc.create!('a2', 'hi')

  emit(cid, 1, 'mount_and_direct', {
    nonStrictErr,
    badScopeErr,
    clashSelfErr,
    reservedErr,
    dupErr,
    directRes,
    call0: calls[0],
    unknownErrOk: unknownErrRes.ok,
    unknownErrCode: unknownErrRes.error?.code,
    unknownErrMsg: unknownErrRes.error?.message,
    unknownErrIsRemote: isRemoteFailure(unknownErrRes.error),
  })

  const scopedCtx = ctx.extend({ [FIXTURE_ID]: 'scoped-1' } as never)
  const scopedNs = (scopedCtx as unknown as Record<string, Record<string, (...a: unknown[]) => Promise<{ ok: boolean; value?: unknown; error?: { code: string; message: string } }>>>)['remote.probe']!
  const detached = scopedNs.create!
  nextResp = { kind: 'ok', value: { ref: 'g2' } }
  const scopedRes = await detached('val-s')

  const ac = new AbortController()
  ac.abort(new Error('stop'))
  nextResp = { kind: 'throw', err: new Error('wire-abort') }
  const cancelledRes = await nsSvc.create!('a3', 'x', ac.signal)

  nextResp = { kind: 'throw', err: new Error('net-down') }
  const carrierRes = await nsSvc.create!('a4', 'x')

  await dispose()
  const withdrawnRes = await detached('after')
  await fiber.dispose()

  emit(cid, 2, 'scoped_and_errors', {
    scopedRes,
    scopedCall: calls[2],
    cancelledCode: cancelledRes.error?.code,
    carrierCode: carrierRes.error?.code,
    carrierMsg: carrierRes.error?.message,
    withdrawnCode: withdrawnRes.error?.code,
    withdrawnMsg: withdrawnRes.error?.message,
    nsGone: (ctx as unknown as Record<string, unknown>)['remote.probe'] === undefined,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_stream_handle_and_normalize'
  let pulls = 0
  let returned = 0
  let receivedUplink: AsyncIterable<unknown> | undefined
  let mode: 'items' | 'remote_err' | 'carrier_err' = 'items'

  const ctx = new Context()
  const conn = makeConn({
    interactions: 'answer',
    rpcOpen: (_ch, _ep, _payload, _sig, uplink) => {
      receivedUplink = uplink
      return {
        [Symbol.asyncIterator]: () => ({
          next: async () => {
            pulls += 1
            if (mode === 'remote_err') {
              const e = Object.assign(new Error('bad stream'), {
                dshRemoteStreamFailure: { kind: 'remote', code: 'gateway/bad', details: {} },
              })
              throw e
            }
            if (mode === 'carrier_err') {
              const e = Object.assign(new Error('lost socket'), {
                dshRemoteStreamFailure: { kind: 'carrier' },
              })
              throw e
            }
            if (pulls === 1) return { value: 'one', done: false }
            if (pulls === 2) return { value: 'two', done: false }
            return { value: undefined, done: true }
          },
          return: async () => {
            returned += 1
            return { value: undefined, done: true }
          },
        }),
      }
    },
  })
  ctx.provide('connection', conn as never)
  ctx.provide('typert', makeTypertStub() as never)
  const fiber = ctx.plugin({ name: 'gw-client', apply })
  await fiber

  const remote = (ctx as unknown as { remote: { $mount: (c: unknown) => Promise<() => Promise<void>> } }).remote
  await remote.$mount({
    package: 'pkg-stream',
    descriptors: [{
      namespace: 'probe',
      method: 'watch',
      mode: 'stream',
      invocation: { kind: 'direct' },
      parameters: [{ name: 'topic', wire: 'topic', source: 'arg', codec: makeStrictCodec() }],
      result: { mode: 'open' },
    }],
  })
  const nsSvc = (ctx as unknown as Record<string, Record<string, (topic: string) => {
    send: (v: unknown) => void
    end: () => void
    dispose: () => void
    [Symbol.asyncIterator]: () => AsyncIterator<unknown>
  }>>)['remote.probe']!

  const h = nsSvc.watch!('t1')
  const pullsBeforeConsume = pulls
  const badUplinkErr = await catchMsg(() => h.send(Number.NaN))
  h.send({ ok: true })
  h.end()
  const got: unknown[] = []
  for await (const v of h) got.push(v)
  const upIt = receivedUplink![Symbol.asyncIterator]()
  const upFirst = await upIt.next()
  const upSecond = await upIt.next()

  mode = 'remote_err'
  const hRemote = nsSvc.watch!('t2')
  let remoteErrInfo: unknown = 'NO_ERR'
  try {
    for await (const _v of hRemote) { /* noop */ }
  } catch (e) {
    remoteErrInfo = { isRemote: isRemoteFailure(e), code: (e as { code?: string }).code, msg: (e as Error).message }
  }

  mode = 'carrier_err'
  const hCarrier = nsSvc.watch!('t3')
  let carrierErrInfo: unknown = 'NO_ERR'
  try {
    for await (const _v of hCarrier) { /* noop */ }
  } catch (e) {
    carrierErrInfo = { isCarrier: e instanceof RemoteStreamCarrierError, msg: (e as Error).message }
  }

  emit(cid, 1, 'stream_and_normalize', {
    pullsBeforeConsume,
    badUplinkErr,
    got,
    upFirst,
    upSecondDone: upSecond.done,
    remoteErrInfo,
    carrierErrInfo,
  })

  mode = 'items'
  pulls = 0
  returned = 0
  const h2 = nsSvc.watch!('t4')
  const it1 = h2[Symbol.asyncIterator]()
  const secondConsumerErr = await catchMsg(() => h2[Symbol.asyncIterator]())
  const retRes = await it1.return?.('bye')
  h2.dispose()
  const sendAfterDisposeErr = await catchMsg(() => h2.send('late'))
  await fiber.dispose()

  emit(cid, 2, 'single_consumer_and_dispose', {
    secondConsumerErr,
    retRes,
    returned,
    sendAfterDisposeErr,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case4(): Promise<void> {
  const cid = 'case_4_remote_events_emit_waterfall_cancel'
  const ctx = new Context()
  const agentCtx = ctx.extend({} as never)
  let disposedOwned = 0
  const rpcResults: unknown[] = []
  const conn = makeConn({
    interactions: 'answer',
    rpcCall: async (_ch, _ep, payload) => {
      rpcResults.push((payload as { args: unknown }).args)
      return { ok: true, value: null }
    },
  })
  const typert = makeTypertStub({
    agent: {
      resolve: (id: string) => (id === 'ag1' ? typertOwnedValue(agentCtx, () => { disposedOwned += 1 }) : undefined),
    },
  })
  ctx.provide('typert', typert as never)

  const frames1: unknown[] = [{ type: 'not-ready' }]
  const re1 = new ClientRemoteEvents(ctx, conn as never, () => ({
    [Symbol.asyncIterator]: () => {
      let i = 0
      return {
        next: async () => (i < frames1.length ? { value: frames1[i++], done: false } : { value: undefined, done: true }),
      }
    },
  }))
  const notReadyErr = await catchMsg(() => conn.getGenSource()!(new AbortController().signal, () => {}))
  await re1.dispose()

  let pushFrame: ((v: unknown) => void) | undefined
  let closeStream: (() => void) | undefined
  const seenEmits: string[] = []
  let readyHost: unknown
  const re2 = new ClientRemoteEvents(ctx, conn as never, () => {
    const q: unknown[] = []
    let wake: (() => void) | undefined
    let ended = false
    pushFrame = (v) => { q.push(v); wake?.(); wake = undefined }
    closeStream = () => { ended = true; wake?.(); wake = undefined }
    return {
      [Symbol.asyncIterator]: () => ({
        next: async () => {
          while (q.length === 0 && !ended) {
            await new Promise<void>((r) => { wake = r })
          }
          if (q.length > 0) return { value: q.shift(), done: false }
          return { value: undefined, done: true }
        },
      }),
    }
  })

  const listener = (msg: string) => { seenEmits.push(msg) }
  const d1 = re2.subscribe(ctx, 'test/emit' as never, listener as never)
  const d2 = re2.subscribe(ctx, 'test/emit' as never, listener as never)

  const genAc = new AbortController()
  const genP = conn.getGenSource()!(genAc.signal, (h) => { readyHost = h })
  pushFrame!({ type: 'ready', clientId: 'c1', host: { home: '/ev-host' } })
  pushFrame!({ type: 'emit', event: 'test/emit', args: ['hello'] })
  await flush()
  d1()
  pushFrame!({ type: 'emit', event: 'test/emit', args: ['world'] })
  await flush()
  d2()

  emit(cid, 1, 'ready_and_emit', {
    notReadyErr,
    readyHost,
    seenEmits,
  })

  let wfCalls = 0
  let cancelAborted = false
  let releaseCancel: (() => void) | undefined
  re2.subscribe(agentCtx, 'test/wf-undef' as never, (() => undefined) as never)
  re2.subscribe(agentCtx, 'test/wf-err' as never, (() => { throw new Error('wf boom') }) as never)
  re2.subscribe(agentCtx, 'test/wf-cancel' as never, (async (req: { signal: AbortSignal }) => {
    wfCalls += 1
    await new Promise<void>((r) => {
      releaseCancel = r
      req.signal.addEventListener('abort', () => { cancelAborted = true; r() }, { once: true })
    })
    return 'too-late'
  }) as never)

  pushFrame!({ type: 'waterfall', event: 'test/wf-undef', eventId: 'e1', agentId: 'ag1', request: { p: 1 } })
  pushFrame!({ type: 'waterfall', event: 'test/wf-unclaimed', eventId: 'e2', agentId: 'ag1', request: { p: 2 } })
  pushFrame!({ type: 'waterfall', event: 'test/wf-err', eventId: 'e3', agentId: 'ag1', request: { p: 3 } })
  pushFrame!({ type: 'waterfall', event: 'test/wf-cancel', eventId: 'e4', agentId: 'ag1', request: { p: 4 } })
  await flush()
  pushFrame!({ type: 'cancel', eventId: 'e4' })
  await flush()
  releaseCancel?.()

  genAc.abort()
  closeStream!()
  await genP
  await re2.dispose()

  const byId = new Map<string, Record<string, unknown>>()
  for (const r of rpcResults as Record<string, unknown>[]) {
    byId.set(String(r.eventId), r)
  }
  emit(cid, 2, 'waterfall_and_cancel', {
    disposedOwned,
    wfCalls,
    cancelAborted,
    e1: byId.get('e1'),
    e1HasValueKey: Object.hasOwn((byId.get('e1')?.outcome as object) ?? {}, 'value'),
    e2: byId.get('e2'),
    e3: byId.get('e3'),
    e4Sent: byId.has('e4'),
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

main().catch((err: unknown) => {
  console.error(err)
  process.exit(1)
})
