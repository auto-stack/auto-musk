// Dual-side differential probe for `@deepseek-ai/dsh-api-remotes` Host BFF (PLAN-229).
import { scopeTarget } from './rc/packages/core/scope/src/index.ts'
import { API_REMOTE_FORWARDED_EVENTS, apply, inject } from './rc/packages/api/remotes/src/index.ts'

function emit(caseId: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...payload })}`)
}

function makeHarness(): {
  ctx: any
  registered: { source?: any; host?: any }
  listeners: Map<string, Array<{ fn: any; disposed: boolean }>>
  disposeCount: () => number
} {
  const registered: { source?: any; host?: any } = {}
  const listeners = new Map<string, Array<{ fn: any; disposed: boolean }>>()
  const ctx: any = {
    effect(fn: any) {
      fn()
      return () => {}
    },
  }
  ctx.typertGateway = {
    registerRemoteEvents(source: any, host: any) {
      registered.source = source
      registered.host = host
      return () => {}
    },
  }
  ctx.on = (event: string, fn: any) => {
    const arr = listeners.get(event) ?? []
    const rec = { fn, disposed: false }
    arr.push(rec)
    listeners.set(event, arr)
    return () => { rec.disposed = true }
  }
  ctx.emit = (event: string, ...args: any[]) => {
    const arr = listeners.get(event) ?? []
    for (const r of arr) {
      if (!r.disposed) r.fn.apply(undefined, args)
    }
  }
  ctx.waterfall = (target: any, event: string, ...args: any[]) => {
    const arr = listeners.get(event) ?? []
    const next = args[args.length - 1]
    const req = args[0]
    for (const r of arr) {
      if (!r.disposed) {
        try {
          return Promise.resolve(r.fn.call(target, req, next))
        } catch (e) {
          return Promise.reject(e)
        }
      }
    }
    return Promise.resolve().then(() => next())
  }
  const disposeCount = (): number => {
    let n = 0
    for (const arr of listeners.values()) {
      for (const r of arr) {
        if (r.disposed) n += 1
      }
    }
    return n
  }
  return { ctx, registered, listeners, disposeCount }
}

async function case1(): Promise<void> {
  const id = 'case_1_allowlist_and_plugin_registration'
  const h = makeHarness()
  apply(h.ctx)
  const emitCount = API_REMOTE_FORWARDED_EVENTS.filter(e => e.mode === 'emit').length
  const wfCount = API_REMOTE_FORWARDED_EVENTS.filter(e => e.mode === 'waterfall').length
  const resEntries = API_REMOTE_FORWARDED_EVENTS.filter(e => 'resources' in e)
  const addedEntry = resEntries.find(e => e.event === 'api-session/added') as any
  const actEntry = resEntries.find(e => e.event === 'api-session/activity') as any
  emit(id, 1, 'allowlist_and_apply', {
    injectList: [...inject],
    totalCount: API_REMOTE_FORWARDED_EVENTS.length,
    emitCount,
    wfCount,
    resCount: resEntries.length,
    resEvents: resEntries.map(e => e.event),
    addedSessionId: addedEntry.resources.session({ sessionId: 's-add' }),
    activitySessionId: actEntry.resources.session('s-act'),
    registeredSourceFn: typeof h.registered.source === 'function',
    hostHasHome: typeof h.registered.host?.home === 'string' && h.registered.host.home.length > 0,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_emit_forwarding_and_json_validation'
  const h = makeHarness()
  apply(h.ctx)
  const ac = new AbortController()
  const iter = h.registered.source(ac.signal) as AsyncIterableIterator<any>
  const selfIter = iter[Symbol.asyncIterator]() === iter
  h.ctx.emit('api-session/status', 's-1', true)
  const s1 = await iter.next()
  h.ctx.emit('commands/change')
  const s2 = await iter.next()
  let badMsg = ''
  try {
    h.ctx.emit('settings/document-updated', 'ui-theme', Number.NaN)
  } catch (e: any) {
    badMsg = e.message
  }
  h.ctx.emit('settings/document-updated', 'ui-theme', 2)
  const s3 = await iter.next()
  const sEndP = iter.next()
  ac.abort()
  const sEnd = await sEndP
  const preAc = new AbortController()
  preAc.abort()
  const preEnd = await h.registered.source(preAc.signal).next()
  emit(id, 1, 'emit_and_json', {
    selfIter,
    s1Event: s1.value.event,
    s1Args: s1.value.args,
    s1ResSid: s1.value.resources.session(...s1.value.args),
    s2Event: s2.value.event,
    s2HasResources: Object.hasOwn(s2.value, 'resources'),
    badMsg,
    s3Args: s3.value.args,
    sEndDone: sEnd.done,
    preEndDone: preEnd.done,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_scoped_waterfall_claim_delegate_reject'
  const h = makeHarness()
  apply(h.ctx)
  const ac = new AbortController()
  const iter = h.registered.source(ac.signal) as AsyncIterableIterator<any>
  const agentCtx = { tag: 'agent-ctx' }
  const agent = { id: 'agent-1', ctx: agentCtx }
  const target = scopeTarget({} as any, agent as any)
  const req = { questions: [], agent }

  // Unscoped waterfall delegates straight to next()
  const unscoped = await h.ctx.waterfall({}, 'user-questions/request', req, () => 'host-fallback')

  // Mismatched agent throws TypeError
  let mismatchName = ''
  let mismatchMsg = ''
  try {
    await h.ctx.waterfall(target, 'user-questions/request', { questions: [], agent: { id: 'other' } }, () => 'fb')
  } catch (e: any) {
    mismatchName = e.name
    mismatchMsg = e.message
  }

  // Claimed result
  const claimedP = h.ctx.waterfall(target, 'user-questions/request', req, () => 'host-fallback')
  const d1 = (await iter.next()).value
  const d1CtxId = d1.context.agentId
  d1.resolve({ kind: 'result', value: 'client-answer' })
  const claimed = await claimedP

  // Delegated next
  const delegatedP = h.ctx.waterfall(target, 'user-questions/request', req, () => 'host-fallback')
  const d2 = (await iter.next()).value
  d2.resolve({ kind: 'next' })
  const delegated = await delegatedP

  // Rejected
  const err = new Error('cancelled')
  const rejP = h.ctx.waterfall(target, 'user-questions/request', req, () => 'host-fallback')
  const d3 = (await iter.next()).value
  d3.reject(err)
  let rejMsg = ''
  try {
    await rejP
  } catch (e: any) {
    rejMsg = e.message
  }

  const doneP = iter.next()
  ac.abort()
  await doneP
  emit(id, 1, 'scoped_waterfall', {
    unscoped,
    mismatchName,
    mismatchMsg,
    d1Event: d1.event,
    d1CtxId,
    claimed,
    delegated,
    rejMsg,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_queue_withdrawal_and_cleanup'
  const h = makeHarness()
  apply(h.ctx)
  const ac = new AbortController()
  const iter = h.registered.source(ac.signal) as AsyncIterableIterator<any>
  const agent = { id: 'agent-1', ctx: {} }
  const target = scopeTarget({} as any, agent as any)
  const deliveryP = iter.next()
  const pendingP = h.ctx.waterfall(target, 'approval/request', { agent }, () => 'fb')
  const reason = new Error('source-removed')
  ac.abort(reason)
  let pendingErr = ''
  try {
    await pendingP
  } catch (e: any) {
    pendingErr = e.message
  }
  const doneStep = await deliveryP
  const disposedAfterAbort = h.disposeCount()

  // Also test return() cleanup path
  const h2 = makeHarness()
  apply(h2.ctx)
  const ac2 = new AbortController()
  const iter2 = h2.registered.source(ac2.signal) as AsyncIterableIterator<any>
  const retStep = await iter2.return!()
  const disposedAfterReturn = h2.disposeCount()

  emit(id, 1, 'withdrawal_and_cleanup', {
    pendingErr,
    doneFlag: doneStep.done,
    disposedAfterAbort,
    retDone: retStep.done,
    disposedAfterReturn,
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
