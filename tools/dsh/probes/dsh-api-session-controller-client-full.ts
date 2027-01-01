// Behavioral differential probe for PLAN-221 (`@deepseek-ai/dsh-api-session-controller` Client Manager, Service & Entry).
import { Context } from './rc/vendor/cordis/src/index.ts'
import { RemoteStream } from './rc/packages/api/gateway/src/client/remote-stream.ts'
import { RemoteError } from './rc/packages/typert/protocol/src/index.ts'
import {
  apply,
  inject,
  SessionCreateError,
  SessionForkError,
} from './rc/packages/api/session-controller/src/client/index.ts'
import { SessionManager } from './rc/packages/api/session-controller/src/client/sessions/manager.ts'
import { ClientSessions } from './rc/packages/api/session-controller/src/client/sessions/service.ts'

function trace(cid: string, step: number, payload: string): void {
  console.log(`TRACE|${JSON.stringify({ case: cid, step, op: 'check', payload })}`)
}

async function flushMicrotasks(n = 16): Promise<void> {
  for (let i = 0; i < n; i++) await Promise.resolve()
}

function makeFakeConn(genVal: number | undefined): { conn: any; setGen: (v: number | undefined) => void } {
  let cur = genVal
  const listeners = new Set<() => void>()
  const conn = {
    generation: {
      getSnapshot: () => cur,
      subscribe: (cb: () => void) => {
        listeners.add(cb)
        return () => { listeners.delete(cb) }
      },
    },
  }
  return {
    conn,
    setGen(v: number | undefined) {
      cur = v
      for (const cb of [...listeners]) cb()
    },
  }
}

function makeParkedIterator(signal: AbortSignal | undefined): AsyncIterableIterator<any> {
  let done = false
  let wake: ((step: IteratorResult<any>) => void) | null = null
  const onAbort = () => {
    done = true
    const w = wake
    wake = null
    if (w) w({ value: undefined, done: true })
  }
  if (signal) {
    if (signal.aborted) onAbort()
    else signal.addEventListener('abort', onAbort, { once: true })
  }
  const it: AsyncIterableIterator<any> = {
    next: () => {
      if (done) return Promise.resolve({ value: undefined, done: true })
      return new Promise((resolve) => { wake = resolve })
    },
    return: () => {
      done = true
      if (signal) signal.removeEventListener('abort', onAbort)
      const w = wake
      wake = null
      if (w) w({ value: undefined, done: true })
      return Promise.resolve({ value: undefined, done: true })
    },
    [Symbol.asyncIterator]() { return it },
  }
  return it
}

function makeBaseRemote(conn: any, overrides: any = {}): any {
  const eventHandlers = new Map<string, ((...args: any[]) => void)[]>()
  return {
    $stream: (opts: any) => new RemoteStream(conn, {
      name: opts.name,
      open: opts.open,
      ended: opts.ended,
      ...(opts.carrierFailed ? { carrierFailed: opts.carrierFailed } : {}),
    }),
    $on: (name: string, cb: (...args: any[]) => void) => {
      const list = eventHandlers.get(name) ?? []
      list.push(cb)
      eventHandlers.set(name, list)
      return () => {
        const cur = eventHandlers.get(name)
        if (!cur) return
        const idx = cur.indexOf(cb)
        if (idx >= 0) cur.splice(idx, 1)
      }
    },
    $emit: (name: string, ...args: any[]) => {
      for (const cb of [...(eventHandlers.get(name) ?? [])]) cb(...args)
    },
    commands: {
      execute: overrides.commandsExecute ?? (async () => ({ ok: true, value: undefined })),
    },
    session: {
      control: overrides.sessionControl ?? ((signal?: AbortSignal) => makeParkedIterator(signal)),
      list: overrides.sessionList ?? (async () => ({ ok: true, value: { items: [] } })),
      search: overrides.sessionSearch ?? (async () => ({ ok: true, value: { items: [], hasMore: false } })),
      create: overrides.sessionCreate ?? (async () => ({ ok: true, value: { sessionId: 'created-1' } })),
      fork: overrides.sessionFork ?? (async () => ({ ok: true, value: { sessionId: 'fork-1' } })),
      rename: overrides.sessionRename ?? (async (body: any) => ({ ok: true, value: { title: body.title, seq: 5 } })),
      projections: overrides.sessionProjections ?? (async () => ({ ok: true, value: null })),
      prompt: overrides.sessionPrompt ?? (async () => ({ ok: true, value: { accepted: true } })),
      cancel: overrides.sessionCancel ?? (async () => ({ ok: true, value: { accepted: true } })),
      attachment: overrides.sessionAttachment ?? (async () => ({ ok: false, error: new RemoteError('not-found', 'nf', {}) })),
      updateQueue: overrides.sessionUpdateQueue ?? (async () => ({ ok: true, value: { accepted: true } })),
      page: overrides.sessionPage ?? (async () => ({ ok: true, value: { records: [], hasMore: false } })),
      follow: overrides.sessionFollow ?? ((_body: any, signal?: AbortSignal) => {
        let yielded = false
        const parked = makeParkedIterator(signal)
        const it: AsyncIterableIterator<any> = {
          next: () => {
            if (!yielded) {
              yielded = true
              return Promise.resolve({
                value: {
                  type: 'snapshot',
                  cursor: 0,
                  records: [],
                  hasMore: false,
                  projections: { asOfSeq: 0, values: {} },
                  assistantStream: { revision: 0 },
                },
                done: false,
              })
            }
            return parked.next()
          },
          return: () => parked.return!(),
          [Symbol.asyncIterator]() { return it },
        }
        return it
      }),
    },
    subagents: {
      prompt: overrides.subagentsPrompt ?? (async () => ({ ok: true, value: { ok: true } })),
      interruptByUser: overrides.subagentsInterrupt ?? (async () => ({ ok: true, value: { accepted: true } })),
    },
  }
}

const origDateNow = Date.now
const origConsoleError = console.error
let loggedErrors: string[] = []

function installHooks(): void {
  loggedErrors = []
  Date.now = () => 1700000000500
  console.error = (label: unknown, err: unknown) => {
    const msg = err && typeof err === 'object' && 'message' in err ? String((err as any).message) : String(err)
    loggedErrors.push(`${String(label)}|${msg}`)
  }
}

function restoreHooks(): void {
  Date.now = origDateNow
  console.error = origConsoleError
}

async function case1(): Promise<void> {
  const cid = 'case_1_manager_catalog_lineage_and_projections'
  installHooks()
  try {
    const { conn } = makeFakeConn(1)
    let projMode = 'seq'
    const remote = makeBaseRemote(conn, {
      sessionList: async () => ({
        ok: true,
        value: {
          items: [
            {
              sessionId: 's1',
              updatedAt: 10,
              running: false,
              blank: true,
              agentAvailable: true,
              cwd: '/repo/alpha',
              projections: { kind: 'sequenced', asOfSeq: 2, values: { title: 'One' } },
            },
            {
              sessionId: 's2',
              updatedAt: 20,
              running: true,
              blank: true,
              agentAvailable: true,
              origin: 'subagent',
              parentSessionId: 's1',
              projections: { kind: 'cached', values: { title: 'Child' } },
            },
          ],
        },
      }),
      sessionProjections: async () => {
        if (projMode === 'seq') return { ok: true, value: { kind: 'sequenced', asOfSeq: 4, values: { title: 'SeqTitle' } } }
        if (projMode === 'mig') return { ok: true, value: { kind: 'migration-required', values: { title: 'CachedTitle' } } }
        return { ok: true, value: null }
      },
      sessionCreate: async (body: any) => {
        if (body.cwd === '/fail-attach') {
          return { ok: false, error: new RemoteError('session/workspace-attach-failed', 'attach fail', { sessionId: 'attach-99' }) }
        }
        return { ok: true, value: { sessionId: 'new-1' } }
      },
      sessionFork: async () => ({ ok: true, value: { sessionId: 'fork-1' } }),
      sessionRename: async () => ({ ok: true, value: { title: 'Renamed', seq: 9 } }),
    })
    const mgr = new SessionManager(remote)
    const p1 = mgr.refreshList()
    const p2 = mgr.refreshList()
    const samePull = p1 === p2
    await p1
    const snap1 = mgr.getListSnapshot()
    const items1 = snap1.items
    // Second identical snapshot reuses entry object reference
    mgr.handleSessionActivity('s1' as any, 5)
    const snap1b = mgr.getListSnapshot()
    const reused = items1[0] === snap1b.items[0] && items1[1] === snap1b.items[1]
    mgr.handleSessionActivity('s1' as any, 30)
    const snap1c = mgr.getListSnapshot()
    const ua1 = snap1c.items.find(x => x.sessionId === 's1')?.updatedAt

    // Effective blank lowered by engagedSessions (s2 was running on pull)
    const s2Blank = snap1c.items.find(x => x.sessionId === 's2')?.blank
    mgr.handleSessionStatus('s2' as any, false)
    const s2StillNotBlank = mgr.getListSnapshot().items.find(x => x.sessionId === 's2')?.blank

    // Control frame baseline + live update
    mgr.handleControlFrame({ type: 'baseline', value: { projections: { s1: { asOfSeq: 3, values: { title: 'BaseTitle' } } } } } as any)
    mgr.handleControlFrame({ type: 'projection', sessionId: 's1', seq: 6, changes: [{ key: 'title', val: 'LiveTitle' }] } as any)
    const tLive = mgr.projectionValues('s1' as any)?.title

    trace(cid, 1, `same=${samePull}|ph=${snap1.phase}|st=${snap1.state}|len=${items1.length}|reused=${reused}|ua1=${ua1}|s2bl=${s2Blank}:${s2StillNotBlank}|tLive=${tLive}`)

    // create ok + workspace-attach-failed placeholder + fork inherits source cwd + rename updates title
    const cOk = await mgr.create({ cwd: '/repo/beta' })
    const cAttach = await mgr.create({ cwd: '/fail-attach' })
    const fOk = await mgr.fork({ sessionId: 's1' as any })
    const rOk = await mgr.rename('s1' as any, 'Renamed')
    const afterMut = mgr.getListSnapshot().items
    const hasAttach = afterMut.some(x => x.sessionId === 'attach-99')
    const forkCwd = afterMut.find(x => x.sessionId === 'fork-1')?.cwd
    const s1Title = mgr.projectionValues('s1' as any)?.title

    // refreshProjections: seq -> ready, mig on s3 -> migration-required, null on s4 -> ready
    await mgr.refreshProjections('s1' as any)
    projMode = 'mig'
    await mgr.refreshProjections('s3' as any)
    projMode = 'null'
    await mgr.refreshProjections('s4' as any)
    const pbs = mgr.getListSnapshot().projectionsBySession
    const pStates = `${pbs['s1' as any]?.state}/${pbs['s3' as any]?.state}/${pbs['s4' as any]?.state}`

    // handleSessionRemoved: durable subagent s2 keeps row with agentAvailable=false; ordinary new-1 removed
    mgr.handleSessionRemoved('s2' as any)
    mgr.handleSessionRemoved('new-1' as any)
    const afterRm = mgr.getListSnapshot().items
    const s2Kept = afterRm.some(x => x.sessionId === 's2')
    const new1Gone = !afterRm.some(x => x.sessionId === 'new-1')

    trace(cid, 2, `c=${cOk.ok}:${cAttach.ok}:${hasAttach}|f=${fOk.ok}:${forkCwd}|rn=${rOk.ok}:${s1Title}|ps=${pStates}|rm=${s2Kept}:${new1Gone}`)
    await mgr.dispose()
  } finally {
    restoreHooks()
  }
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_manager_subagent_resolution_and_dispose'
  installHooks()
  try {
    const { conn } = makeFakeConn(1)
    let listCalls = 0
    let projCalls = 0
    const remote = makeBaseRemote(conn, {
      sessionList: async () => {
        listCalls++
        return {
          ok: true,
          value: {
            items: [
              { sessionId: 'p1', updatedAt: 1, running: false, blank: false, agentAvailable: true },
              { sessionId: 'sub-hdr', updatedAt: 2, running: false, blank: false, agentAvailable: true, origin: 'subagent', parentSessionId: 'p1' },
            ],
          },
        }
      },
      sessionProjections: async () => {
        projCalls++
        return { ok: true, value: { kind: 'sequenced', asOfSeq: 1, values: { subagentCatalog: [{ id: 'cat-1', mode: 'continuable' }] } } }
      },
      sessionSearch: async (body: any) => ({
        ok: true,
        value: { items: [{ sessionId: 'p1', snippet: `hit:${body.query}` }], hasMore: true },
      }),
    })
    const mgr = new SessionManager(remote)
    await mgr.refreshList()
    let unknownErr = ''
    try { mgr.resolveTarget('missing' as any) } catch (e: any) { unknownErr = e.message }
    const expId = mgr.resolveTarget({ parentSessionId: 'p1' as any, childSessionId: 'exp-1' as any, mode: 'continuable' })
    await mgr.refreshProjections('p1' as any)
    const catAddr = mgr.subagentAddress('cat-1' as any)
    const hdrAddr = mgr.subagentAddress('sub-hdr' as any)
    const sr = await mgr.search('hello', new AbortController().signal)
    const srStr = sr.ok ? `${sr.value.items.length}:${sr.value.items[0].snippet}:${sr.value.hasMore}` : 'ERR'

    trace(cid, 1, `unk=${unknownErr}|exp=${expId}|cat=${catAddr?.parentSessionId}:${catAddr?.mode}|hdr=${hdrAddr?.parentSessionId}:${hdrAddr?.mode}|sr=${srStr}`)

    const sExp = mgr.get('exp-1' as any)
    const sFake = mgr.get('p1' as any)
    await mgr.drop('exp-1' as any, sFake)
    const stillThere = mgr.get('exp-1' as any) === sExp
    await mgr.drop('exp-1' as any, sExp)
    const replaced = mgr.get('exp-1' as any) !== sExp

    const beforeConn = `${listCalls}:${projCalls}`
    mgr.handleConnected()
    await flushMicrotasks()
    const afterConn = `${listCalls}:${projCalls}`

    await mgr.dispose()
    mgr.handleSessionAdded({ sessionId: 'after-disp' as any, updatedAt: 9, running: false, blank: true, agentAvailable: true })
    const afterDispHas = mgr.getListSnapshot().items.some(x => x.sessionId === 'after-disp')

    trace(cid, 2, `drop=${stillThere}:${replaced}|conn=${beforeConn}->${afterConn}|ad=${afterDispHas}`)
  } finally {
    restoreHooks()
  }
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_service_titles_errors_retain_and_fork'
  installHooks()
  try {
    const { conn } = makeFakeConn(1)
    let forkOrder: string[] = []
    let renamedTitle = ''
    const remote = makeBaseRemote(conn, {
      sessionList: async () => ({
        ok: true,
        value: {
          items: [
            { sessionId: 't1', updatedAt: 1, running: false, blank: false, agentAvailable: true, projections: { kind: 'sequenced', asOfSeq: 1, values: { title: 'Plan (1)' } } },
            { sessionId: 't2', updatedAt: 2, running: false, blank: false, agentAvailable: true, cwd: '/workspace/my-app', projections: { kind: 'sequenced', asOfSeq: 1, values: { title: 'Plan (2)' } } },
            { sessionId: 't3', updatedAt: 3, running: false, blank: false, agentAvailable: true, cwd: '/workspace/demo' },
            { sessionId: 't4', updatedAt: 4, running: false, blank: false, agentAvailable: true },
            { sessionId: 't5', updatedAt: 5, running: false, blank: false, agentAvailable: true, projections: { kind: 'sequenced', asOfSeq: 1, values: { title: '计划（009）' } } },
            { sessionId: 't6', updatedAt: 6, running: false, blank: false, agentAvailable: true, projections: { kind: 'sequenced', asOfSeq: 1, values: { title: 'T (999999999999999999999)' } } },
          ],
        },
      }),
      sessionCreate: async () => ({ ok: false, error: new RemoteError('session/quota', 'full', {}) }),
      sessionFork: async () => {
        forkOrder.push('forked')
        return { ok: true, value: { sessionId: 'child-f' } }
      },
      sessionRename: async (body: any) => {
        forkOrder.push('renamed')
        renamedTitle = body.title
        return { ok: true, value: { title: body.title, seq: 10 } }
      },
    })
    const ctx = new Context()
    const svc = new ClientSessions(ctx, remote)
    await svc.refresh()
    const byId = svc.list.getSnapshot().byId
    const titles = `${byId['t1' as any].displayTitle}|${byId['t3' as any].displayTitle}|${byId['t4' as any].displayTitle}`

    let createErrStr = ''
    try { await svc.create({ sessionId: 'req-1' as any }) } catch (e: any) {
      createErrStr = `${e instanceof SessionCreateError}:${e.name}:${e.requestedSessionId}:${e.rpcError.code}`
    }
    const forkErr = new SessionForkError(new RemoteError('session/bad', 'bad', {}), 'src-1' as any)
    const forkErrStr = `${forkErr.name}:${forkErr.sourceSessionId}:${forkErr.message}`

    // fork increaseTitle tests: ASCII skip taken, full-width leading zeros, arbitrary BigInt
    await svc.fork({ sessionId: 't1' as any, increaseTitle: true, onCreated: () => forkOrder.push('created') })
    const f1 = renamedTitle
    await svc.fork({ sessionId: 't5' as any, increaseTitle: true })
    const f2 = renamedTitle
    await svc.fork({ sessionId: 't6' as any, increaseTitle: true })
    const f3 = renamedTitle

    trace(cid, 1, `dt=${titles}|ce=${createErrStr}|fe=${forkErrStr}|fk=${f1}/${f2}/${f3}|ord=${forkOrder.join(',')}`)

    // retain / retainInfo / scopeOf / sessionOf / double retain / partial & final release / using
    let obsCount = 0
    const infoSrc = svc.retainInfo('t1' as any)
    const unsub = infoSrc.subscribe(() => { obsCount++ })
    const r1 = svc.retain('t1' as any, { source: 'controllerOperation' })
    const r2 = svc.retain('t1' as any, { source: 'gateway' })
    await r1.ready
    await r2.ready
    const rb1 = infoSrc.getSnapshot()
    const isNullProto = Object.getPrototypeOf(rb1.retainedBy) === null
    const scopeCtx = svc.scope('t1' as any)!
    const idOk = svc.scopeOf(scopeCtx) === 't1'
    const sessOk = svc.sessionOf(scopeCtx) === r1.binding.session
    const sessBad = svc.sessionOf(ctx) === undefined
    r1.release()
    let relErr = ''
    try { void r1.binding } catch (e: any) { relErr = e.message }
    const stillLive = svc.scope('t1' as any) !== undefined
    r2.release()
    const gone = svc.scope('t1' as any) === undefined
    // Re-retain t1 with a new generation and verify stale scopeCtx is rejected by scopeIdentityOf
    const r3 = svc.retain('t1' as any, { source: 'gateway' })
    const staleRejected = svc.sessionOf(scopeCtx) === undefined
    r3.release()

    let usedId = ''
    await svc.using('t3' as any, { source: 'controllerOperation' }, (ref) => { usedId = ref.sessionId })
    const usedGone = svc.scope('t3' as any) === undefined

    const abCtrl = new AbortController()
    abCtrl.abort(new Error('pre-aborted'))
    let abErr = ''
    try { svc.retain('t1' as any, { source: 'gateway', signal: abCtrl.signal }) } catch (e: any) { abErr = e.message }

    unsub()
    trace(cid, 2, `np=${isNullProto}|cnt=${rb1.referenceCount}|obs=${obsCount > 0}|sc=${idOk}:${sessOk}:${sessBad}:${staleRejected}|rel=${relErr}|live=${stillLive}:${gone}|use=${usedId}:${usedGone}|ab=${abErr}`)
    await ctx.fiber.dispose()
  } finally {
    restoreHooks()
  }
  console.log(`CASE_PASS|${cid}`)
}

async function case4(): Promise<void> {
  const cid = 'case_4_client_apply_wiring_and_control_stream'
  installHooks()
  try {
    const { conn, setGen } = makeFakeConn(undefined)
    let ctlOpenCalls = 0
    const remote = makeBaseRemote(conn, {
      sessionControl: (signal?: AbortSignal) => {
        ctlOpenCalls++
        let yielded = false
        const parked = makeParkedIterator(signal)
        const it: AsyncIterableIterator<any> = {
          next: () => {
            if (!yielded) {
              yielded = true
              return Promise.resolve({
                value: {
                  type: 'baseline',
                  value: { projections: { s10: { asOfSeq: 2, values: { title: 'CtlTitle' } } } },
                },
                done: false,
              })
            }
            return parked.next()
          },
          return: () => parked.return!(),
          [Symbol.asyncIterator]() { return it },
        }
        return it
      },
    })
    const regSpecs: Record<string, any> = {}
    const ctx = new Context()
    ctx.reflect.provide('connection', conn, undefined)
    ctx.reflect.provide('remote', remote, undefined)
    ctx.reflect.provide('typert', {
      contexts: {
        registerClient(name: string, s: any) {
          regSpecs[name] = s
          return () => { delete regSpecs[name] }
        },
      },
    }, undefined)
    apply(ctx)
    const beforeGen = ctlOpenCalls
    setGen(1)
    await flushMicrotasks(24)
    const afterGen = ctlOpenCalls
    const sessions = ctx.get('sessions') as ClientSessions

    // $on event routing
    remote.$emit('api-session/added', { sessionId: 's10', updatedAt: 100, running: false, blank: true, agentAvailable: true })
    remote.$emit('api-session/status', 's10', true)
    remote.$emit('api-session/activity', 's10', 250)
    await flushMicrotasks()
    const row = sessions.list.getSnapshot().byId['s10' as any]
    const ctlTitle = sessions.list.getSnapshot().projectionsBySession['s10' as any]?.values?.title

    trace(cid, 1, `inj=${inject.join(',')}|gen=${beforeGen}->${afterGen}|row=${row?.id}:${row?.running}:${row?.blank}:${row?.updatedAt}|ct=${ctlTitle}`)

    // typert agent context resolver returns owned value releasing gateway retention
    const owned = regSpecs['agent'].resolve('s10')
    const ident = regSpecs['agent'].identity(owned.value)
    const rbBefore = sessions.retainInfo('s10' as any).getSnapshot().referenceCount
    owned[Symbol.dispose]()
    const rbAfter = sessions.retainInfo('s10' as any).getSnapshot().referenceCount

    remote.$emit('api-session/removed', 's10')
    await flushMicrotasks()
    const gone = sessions.list.getSnapshot().byId['s10' as any] === undefined

    await ctx.fiber.dispose()
    let dispErr = ''
    try { sessions.retain('s10' as any, { source: 'gateway' }) } catch (e: any) { dispErr = e.message }

    trace(cid, 2, `id=${ident}|rb=${rbBefore}->${rbAfter}|gone=${gone}|disp=${dispErr}`)
  } finally {
    restoreHooks()
  }
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
