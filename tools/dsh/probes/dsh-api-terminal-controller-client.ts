import { Context } from './rc/vendor/cordis/src/index.ts'
import { createSnapshotStore } from './rc/packages/client/store/src/index.ts'
import { RemoteStream, type ClientRemote } from './rc/packages/api/gateway/src/client/index.ts'
import { RemoteError, remoteErrorOf } from './rc/packages/typert/protocol/src/index.ts'
import { preferredShell, rememberShell } from './rc/packages/api/terminal-controller/src/client/shell-preference.ts'
import { TerminalBindings } from './rc/packages/api/terminal-controller/src/client/bindings.ts'
import { TerminalCloseRequests } from './rc/packages/api/terminal-controller/src/client/close-requests.ts'
import { TerminalInventory } from './rc/packages/api/terminal-controller/src/client/inventory.ts'
import { TerminalWindowHold } from './rc/packages/api/terminal-controller/src/client/retention.ts'
import { TerminalRosters } from './rc/packages/api/terminal-controller/src/client/roster.ts'
import { TerminalView } from './rc/packages/api/terminal-controller/src/client/model.ts'
import { apply as applyClientTerminals } from './rc/packages/api/terminal-controller/src/client/index.ts'
import type { SessionId } from './rc/packages/session/src/types.ts'
import type {
  TerminalEnvironment,
  TerminalFrame,
  TerminalInput,
  TerminalRetentionFrame,
  WebTerminalId,
  WebTerminalInfo,
} from './rc/packages/api/terminal-controller/src/types.ts'

function emit(cid: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: cid, step, op, ...fields })}`)
}

async function flush(): Promise<void> {
  for (let i = 0; i < 40; i += 1) await Promise.resolve()
}

function defer<T>() {
  let resolve!: (v: T) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<T>((r, j) => { resolve = r; reject = j })
  return { promise, resolve, reject }
}

function makeQueue<T>() {
  const q: Array<IteratorResult<T>> = []
  let wake: (() => void) | undefined
  let ended = false
  let failErr: unknown
  let failed = false
  const push = (v: T) => { q.push({ done: false, value: v }); wake?.(); wake = undefined }
  const end = () => { ended = true; q.push({ done: true, value: undefined }); wake?.(); wake = undefined }
  const fail = (e: unknown) => { failed = true; failErr = e; wake?.(); wake = undefined }
  const iter = {
    return: async () => { end(); return { done: true as const, value: undefined } },
    [Symbol.asyncIterator]: () => ({
      next: async (): Promise<IteratorResult<T>> => {
        while (q.length === 0 && !ended && !failed) await new Promise<void>((r) => { wake = r })
        if (q.length > 0) return q.shift()!
        if (failed) throw failErr
        return { done: true, value: undefined }
      },
      return: async () => { end(); return { done: true as const, value: undefined } },
    }),
  }
  return { iter, push, end, fail }
}

function bindAbort<T>(q: ReturnType<typeof makeQueue<T>>, signal?: AbortSignal): void {
  if (!signal) return
  if (signal.aborted) { q.end(); return }
  signal.addEventListener('abort', () => { q.end() }, { once: true })
}

function makeMemoryStorage() {
  const data = new Map<string, string>()
  let throwOnRead = false
  let throwOnWrite = false
  return {
    data,
    setThrowRead(v: boolean) { throwOnRead = v },
    setThrowWrite(v: boolean) { throwOnWrite = v },
    get length() { return data.size },
    key(index: number) { return [...data.keys()][index] ?? null },
    getItem(k: string) {
      if (throwOnRead) throw new Error('storage read blocked')
      return data.get(k) ?? null
    },
    setItem(k: string, v: string) {
      if (throwOnWrite) throw new Error('storage write blocked')
      data.set(k, v)
    },
    removeItem(k: string) {
      if (throwOnWrite) throw new Error('storage write blocked')
      data.delete(k)
    },
  }
}

function mkInfo(id: string, title: string, cols = 80, rows = 24): WebTerminalInfo {
  return {
    id: id as WebTerminalId,
    shell: { path: '/bin/sh', name: 'sh', args: [] },
    title,
    cwd: '/work',
    cols,
    rows,
    state: 'running',
    exitCode: null,
    origin: 'user',
    control: 'user',
  }
}

function mkEnv(maxInputBytes = 100): TerminalEnvironment {
  return {
    maxCols: 120,
    maxRows: 40,
    maxInputBytes,
    maxBufferedBytes: 512,
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_storage_bindings_and_close_requests'
  const store = makeMemoryStorage()
  const errors: string[] = []
  const origLs = (globalThis as any).localStorage
  const origErr = console.error
  ;(globalThis as any).localStorage = store
  console.error = (msg: string) => { errors.push(String(msg)) }
  try {
    const pref0 = preferredShell()
    rememberShell('/bin/zsh')
    const pref1 = preferredShell()

    const a = new TerminalBindings()
    const b = new TerminalBindings()
    a.set('s1' as SessionId, 'c1', 't1' as WebTerminalId)
    b.set('s1' as SessionId, 'c2', 't2' as WebTerminalId)
    a.delete('s1' as SessionId, 'c1')
    const reloaded = new TerminalBindings()
    const badKey = 'dsh.terminal.binding.v1.' + JSON.stringify(['s1', 'bad'])
    store.data.set(badKey, '"bad/id"')
    const badJsonKey = 'dsh.terminal.binding.v1.' + JSON.stringify(['s1', 'broken'])
    store.data.set(badJsonKey, '{broken')
    store.setThrowRead(true)
    const cachedWhileBlocked = b.get('s1' as SessionId, 'c2')
    const missWhileBlocked = reloaded.get('s1' as SessionId, 'missing')
    store.setThrowRead(false)
    store.setThrowWrite(true)
    b.set('s1' as SessionId, 'c3', 't3' as WebTerminalId)
    const writeErrCount = errors.length
    store.setThrowWrite(false)

    emit(cid, 1, 'shell_pref_and_bindings', {
      pref0,
      pref1,
      reloadedC1: reloaded.get('s1' as SessionId, 'c1') ?? null,
      reloadedC2: reloaded.get('s1' as SessionId, 'c2') ?? null,
      badId: reloaded.get('s1' as SessionId, 'bad') ?? null,
      badJson: reloaded.get('s1' as SessionId, 'broken') ?? null,
      cachedWhileBlocked: cachedWhileBlocked ?? null,
      missWhileBlocked: missWhileBlocked ?? null,
      writeErrCount,
    })

    errors.length = 0
    store.data.clear()
    store.data.set('dsh.terminal.close.v1.t-ok', JSON.stringify({ sessionId: 's1', id: 't-ok', title: 'ok' }))
    store.data.set('dsh.terminal.close.v1.wrong', JSON.stringify({ sessionId: 's1', id: 't-other', title: 'bad' }))
    store.data.set('other.key', 'ignored')
    const cr = new TerminalCloseRequests()
    const initialIds = cr.pending().map(r => r.id)
    const recoveryErrCount = errors.length
    cr.save({ sessionId: 's1' as SessionId, id: 't-2' as WebTerminalId, title: 'two' })
    cr.remove('t-ok' as WebTerminalId)
    const afterIds = cr.pending().map(r => r.id)
    const persisted = new TerminalCloseRequests().pending().map(r => r.id)

    emit(cid, 2, 'close_requests_recovery', {
      initialIds,
      recoveryErrCount,
      afterIds,
      persisted,
    })
    console.log(`CASE_PASS|${cid}`)
  } finally {
    ;(globalThis as any).localStorage = origLs
    console.error = origErr
  }
}

async function case2(): Promise<void> {
  const cid = 'case_2_inventory_and_window_hold'
  let loadCalls = 0
  let d = defer<{ ok: true; value: WebTerminalInfo[] } | { ok: false; error: Error }>()
  const inv = new TerminalInventory(() => {
    loadCalls += 1
    return d.promise
  })
  const p1 = inv.read(false)
  const p2 = inv.read(false)
  const samePromise = p1 === p2
  inv.update(mkInfo('t2', 'two'))
  inv.remove('t1')
  inv.reconcile([mkInfo('t2', 'two-v2'), mkInfo('t3', 'three')])
  d.resolve({ ok: true, value: [mkInfo('t1', 'one'), mkInfo('t4', 'four')] })
  const m1 = await p1
  const keys1 = [...m1.keys()]
  const t2Title = m1.get('t2' as WebTerminalId)?.title ?? null
  await inv.read(false)
  const callsAfterCached = loadCalls

  d = defer()
  const pr = inv.reset()!
  d.reject(new Error('net down'))
  let resetErr = ''
  try { await pr } catch (e) { resetErr = (e as Error).message }
  let cachedFailErr = ''
  try { await inv.read(false) } catch (e) { cachedFailErr = (e as Error).message }
  const callsAfterFailCache = loadCalls

  d = defer()
  const p3 = inv.read(true)
  d.resolve({ ok: true, value: [mkInfo('t5', 'five')] })
  const m3 = await p3
  const keys3 = [...m3.keys()]
  await inv.dispose()
  let disposedErr = ''
  try { await inv.read(false) } catch (e) { disposedErr = (e as Error).message }

  emit(cid, 1, 'inventory_coalesce_and_overlay', {
    samePromise,
    keys1,
    t2Title,
    callsAfterCached,
    resetErr,
    cachedFailErr,
    callsAfterFailCache,
    keys3,
    disposedErr,
  })

  const holdQ = makeQueue<TerminalRetentionFrame>()
  const gateway: Pick<ClientRemote, '$stream'> = {
    $stream: options => new RemoteStream({ generation: createSnapshotStore(undefined) }, options),
  }
  const hold = new TerminalWindowHold(
    gateway,
    { retain: (_s: string, _id: string, signal?: AbortSignal) => { bindAbort(holdQ, signal); return holdQ.iter } } as any,
    's1' as SessionId,
    't1' as WebTerminalId,
  )
  const ac1 = new AbortController()
  const w1 = hold.ready(ac1.signal).then(() => 'ok', (e: Error) => e.name)
  ac1.abort()
  const c1Res = await w1
  const ac2 = new AbortController()
  const w2 = hold.ready(ac2.signal).then(() => 'ok', (e: Error) => e.message)
  holdQ.push({ type: 'retained' })
  const c2Res = await w2
  holdQ.end()
  await flush()
  const failedAfterEnd = hold.failed
  let endCode = ''
  try { await hold.ready(new AbortController().signal) } catch (e) { endCode = remoteErrorOf(e)?.code ?? '' }
  await hold.dispose()

  emit(cid, 2, 'window_hold_ack_cancel_and_end', {
    c1Res,
    c2Res,
    failedAfterEnd,
    endCode,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_rosters_and_terminal_view'
  let openCount = 0
  let disposedCount = 0
  let activeQ = makeQueue<WebTerminalInfo[]>()
  const rosterErrors: string[] = []
  const received: string[][] = []
  const gateway: Pick<ClientRemote, '$stream'> = {
    $stream: (options) => {
      openCount += 1
      const s = new RemoteStream({ generation: createSnapshotStore(undefined) }, options)
      const origDisp = s.dispose.bind(s)
      s.dispose = async () => { disposedCount += 1; return origDisp() }
      return s
    },
  }
  const rosters = new TerminalRosters(
    gateway,
    { watch: (_s: string, signal?: AbortSignal) => { bindAbort(activeQ, signal); return activeQ.iter } } as any,
    (_sid, terms) => { received.push(terms.map(t => t.id)) },
    (e) => { rosterErrors.push((e as Error).message) },
  )
  const l2Seen: string[][] = []
  const l3Seen: string[][] = []
  const r1 = rosters.watch('s1' as SessionId, () => { throw new Error('listener boom') })
  const r2 = rosters.watch('s1' as SessionId, (terms) => { l2Seen.push(terms.map(t => t.id)) })
  activeQ.push([mkInfo('t1', 'one')])
  await flush()
  const r3 = rosters.watch('s1' as SessionId, (terms) => { l3Seen.push(terms.map(t => t.id)) })
  r1()
  r2()
  const disposedWhileL3 = disposedCount
  r3()
  await flush()
  const disposedAfterLast = disposedCount
  activeQ = makeQueue<WebTerminalInfo[]>()
  const r4 = rosters.watch('s1' as SessionId, () => {})
  activeQ.fail(new Error('roster broke'))
  await flush()
  activeQ = makeQueue<WebTerminalInfo[]>()
  rosters.resume()
  await flush()
  r4()
  await rosters.dispose()

  emit(cid, 1, 'rosters_share_replay_and_resume', {
    received,
    l2Seen,
    l3Seen,
    listenerErr: rosterErrors[0] ?? '',
    disposedWhileL3,
    disposedAfterLast,
    openCount,
    hasBreakErr: rosterErrors.includes('roster broke'),
  })

  const store = makeMemoryStorage()
  const origLs = (globalThis as any).localStorage
  ;(globalThis as any).localStorage = store
  try {
    rememberShell('/bin/zsh')
    const sent: TerminalInput[] = []
    const viewQ = makeQueue<TerminalFrame>()
    const createReqs: any[] = []
    const renameReqs: string[] = []
    const closedIds: string[] = []
    const viewRemote: any = {
      environment: async () => ({ ok: true, value: mkEnv(100) }),
      shells: async () => ({ ok: true, value: [{ path: '/bin/bash', name: 'bash', args: [] }, { path: '/bin/zsh', name: 'zsh', args: [] }] }),
      create: async (_sid: string, req: any) => { createReqs.push(req); return { ok: true, value: mkInfo(req.id, 'zsh', req.cols, req.rows) } },
      attach: (_s: string, _id: string, signal?: AbortSignal) => {
        bindAbort(viewQ, signal)
        const h: any = {
          send: (cmd: TerminalInput) => { sent.push(cmd) },
          [Symbol.asyncIterator]: () => viewQ.iter[Symbol.asyncIterator](),
        }
        return h
      },
      rename: async (_sid: string, _id: string, title: string) => { renameReqs.push(title); return { ok: true, value: undefined } },
      close: async (_sid: string, id: string) => { closedIds.push(id); return { ok: true, value: undefined } },
    }
    const vInv = new TerminalInventory(async () => ({ ok: true, value: [] }))
    const viewGw: Pick<ClientRemote, '$stream'> = {
      $stream: options => new RemoteStream({ generation: createSnapshotStore(undefined) }, options),
    }
    const tv = new TerminalView('s1' as SessionId, viewRemote, viewGw, vInv, 'tv1' as WebTerminalId, true)
    const unmount = tv.mount()
    await flush()
    viewQ.push({
      type: 'snapshot',
      sequence: 1,
      info: mkInfo('tv1', 'zsh', 80, 24),
      writable: true,
      screen: { cols: 80, rows: 24, lines: [], cursorX: 0, cursorY: 0 },
      inputWindow: { maxBytes: 120, frameOverheadBytes: 10 },
    } as any)
    await flush()
    const rev1 = tv.state.getSnapshot().render?.revision ?? 0
    tv.acknowledge(rev1)
    await flush()
    tv.write('hi', true)
    tv.resize(200, 100)
    viewQ.push({ type: 'ack', sequence: 1 })
    viewQ.push({ type: 'ack', sequence: 2, refusal: 'read-only' })
    await flush()
    const writableAfterRefusal = tv.state.getSnapshot().writable
    await tv.rename('  Renamed  ')
    const renamedTitle = tv.state.getSnapshot().title ?? ''
    await tv.close()
    const closedPhase = tv.state.getSnapshot().phase
    unmount()
    await tv.dispose()

    const q2 = makeQueue<TerminalFrame>()
    const tv2 = new TerminalView('s1' as SessionId, {
      ...viewRemote,
      environment: async () => ({ ok: true, value: mkEnv(10) }),
      create: async (_sid: string, req: any) => ({ ok: true, value: mkInfo(req.id, 'zsh', req.cols, req.rows) }),
      attach: (_s: string, _id: string, signal?: AbortSignal) => {
        bindAbort(q2, signal)
        return { send: () => {}, [Symbol.asyncIterator]: () => q2.iter[Symbol.asyncIterator]() }
      },
    }, viewGw, vInv, 'tv2' as WebTerminalId, true)
    tv2.mount()
    await flush()
    q2.push({
      type: 'snapshot',
      sequence: 1,
      info: mkInfo('tv2', 'zsh', 80, 24),
      writable: true,
      screen: { cols: 80, rows: 24, lines: [], cursorX: 0, cursorY: 0 },
      inputWindow: { maxBytes: 120, frameOverheadBytes: 10 },
    } as any)
    await flush()
    tv2.write('中中中中')
    const overIssue = tv2.state.getSnapshot().issue ?? ''
    await tv2.dispose()

    emit(cid, 2, 'terminal_view_flow_and_limits', {
      chosenShell: createReqs[0]?.shellPath ?? '',
      sentTypes: sent.map(c => c.type),
      sentTyped: (sent[0] as any)?.typed === true,
      resizedCols: (sent[1] as any)?.cols ?? 0,
      resizedRows: (sent[1] as any)?.rows ?? 0,
      writableAfterRefusal,
      renamedTitle,
      closedPhase,
      closedIds,
      overIssue,
    })
    console.log(`CASE_PASS|${cid}`)
  } finally {
    ;(globalThis as any).localStorage = origLs
  }
}

async function case4(): Promise<void> {
  const cid = 'case_4_client_terminals_lifecycle'
  const store = makeMemoryStorage()
  const origLs = (globalThis as any).localStorage
  ;(globalThis as any).localStorage = store
  try {
    let listCalls = 0
    let retainCalls = 0
    let closeCalls = 0
    const closeQueue: Array<{ ok: boolean; error?: Error; value?: undefined }> = [
      { ok: false, error: new Error('busy') },
      { ok: true, value: undefined },
      { ok: false, error: new RemoteError('session/not-found', 'gone', {} as any) },
    ]
    const retainQs: Array<ReturnType<typeof makeQueue<TerminalRetentionFrame>>> = []
    const remoteTerminal: any = {
      list: async () => { listCalls += 1; return { ok: true, value: [mkInfo('term-a', 'A'), mkInfo('term-b', 'B')] } },
      shells: async () => ({ ok: true, value: [{ path: '/bin/sh', name: 'sh', args: [] }, { path: '/bin/zsh', name: 'zsh', args: [] }] }),
      environment: async () => ({ ok: true, value: mkEnv(100) }),
      create: async (_sid: string, req: any) => ({ ok: true, value: mkInfo(req.id, 'A', req.cols, req.rows) }),
      retain: (_s: string, _id: string, signal?: AbortSignal) => {
        retainCalls += 1
        const q = makeQueue<TerminalRetentionFrame>()
        bindAbort(q, signal)
        q.push({ type: 'retained' })
        retainQs.push(q)
        return q.iter
      },
      attach: (_s: string, _id: string, signal?: AbortSignal) => {
        const q = makeQueue<TerminalFrame>()
        bindAbort(q, signal)
        return { send: () => {}, [Symbol.asyncIterator]: () => q.iter[Symbol.asyncIterator]() }
      },
      watch: (_s: string, signal?: AbortSignal) => {
        const q = makeQueue<WebTerminalInfo[]>()
        bindAbort(q, signal)
        return q.iter
      },
      rename: async () => ({ ok: true, value: undefined }),
      close: async () => {
        closeCalls += 1
        const next = closeQueue.shift() ?? { ok: true, value: undefined }
        return next
      },
    }
    const ctx = new Context()
    ctx.provide('connection', { generation: createSnapshotStore(undefined) } as any)
    ctx.provide('remote', {
      terminal: remoteTerminal,
      $stream: (options: any) => new RemoteStream({ generation: createSnapshotStore(undefined) }, options),
    } as any)
    applyClientTerminals(ctx)
    const svc = (ctx as any).webTerminals
    svc.selectShell('/bin/zsh')
    const menu = await svc.launchShells('s1', new AbortController().signal)
    svc.bind('s1', 'c-a', 'term-a')
    const boundA = svc.boundTerminal('s1', 'c-a')
    const repA = svc.isRepresented('s1', 'term-a')
    svc.retainTabs([{ sessionId: 's1', tabId: 'tab-a', contentId: 'c-a' }])
    await flush()
    svc.view('s1', 'tab-a', 'c-a', 'term-a')
    await flush()
    const recovered = (await svc.recover('s1', false)).map((i: WebTerminalInfo) => i.id)

    emit(cid, 1, 'service_shells_views_and_holds', {
      selectedShell: menu.selectedShell ?? '',
      boundA: boundA ?? '',
      repA,
      retainCalls,
      recovered,
    })

    svc.close('s1', 'tab-a', 'c-a')
    await flush()
    const failCount1 = svc.closeFailures.getSnapshot().length
    svc.retryClose('term-a')
    await flush()
    const failCount2 = svc.closeFailures.getSnapshot().length
    svc.close('s1', 'tab-b', 'c-b', 'term-b')
    await flush()
    const failCount3 = svc.closeFailures.getSnapshot().length
    const listBeforeReset = listCalls
    ctx.emit('connection/reset' as any)
    await flush()
    const listAfterFirstReset = listCalls
    ctx.emit('connection/reset' as any)
    await flush()
    const listAfterSecondReset = listCalls
    await ctx.fiber.dispose()

    emit(cid, 2, 'close_failures_reset_and_dispose', {
      failCount1,
      failCount2,
      failCount3,
      closeCalls,
      listBeforeReset,
      listAfterFirstReset,
      listAfterSecondReset,
    })
    console.log(`CASE_PASS|${cid}`)
  } finally {
    ;(globalThis as any).localStorage = origLs
  }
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
