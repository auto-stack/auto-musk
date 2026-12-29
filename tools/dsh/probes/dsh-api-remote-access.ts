import { Context } from './rc/vendor/cordis/src/index.ts'
import RemoteAccessService, {
  REMOTE_ACCESS_SNAPSHOT_KEY,
} from './rc/packages/api/remote-access/src/index.ts'
import {
  ClientAccessState,
  parseInjectedBaseline,
} from './rc/packages/api/remote-access/src/client/state.ts'
import { whenAllowed } from './rc/packages/api/remote-access/src/client/when-allowed.ts'
import { mountAccess } from './rc/packages/api/remote-access/src/client/mount.ts'

function emit(cid: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: cid, step, op, ...fields })}`)
}

async function flush(): Promise<void> {
  for (let i = 0; i < 12; i += 1) await Promise.resolve()
}

function catchMsg(fn: () => unknown): string {
  try {
    fn()
    return 'NO_ERR'
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_decide_and_allows'
  const warns: string[] = []
  const ctx = new Context()
  const ra = new RemoteAccessService(ctx)
  ;(ctx as unknown as { logger: { warn: (...a: unknown[]) => void } }).logger = {
    warn: (m: unknown) => { warns.push(typeof m === 'string' ? m : (m instanceof Error ? m.message : String(m))) },
  }

  const guest = { kind: 'guest', id: 'g1', a: 1, b: 2 }
  const owner = { kind: 'owner' }
  const globalRes = { kind: 'global' as const }
  const room1 = { kind: 'room' as never, id: 'r1' } as never
  const room2 = { kind: 'room' as never, id: 'r2' } as never

  const allowOwner = ra.decide({ principal: owner, action: 'any/op', resources: [globalRes] })
  const allowFollow = ra.decide({ principal: guest as never, action: 'remoteAccess/follow', resources: [globalRes] })
  const noPolicy = ra.decide({ principal: guest as never, action: 'room/read', resources: [room1] })

  let mode: 'ok' | 'throw_bindings' = 'ok'
  const disp = ra.registerPolicy('guest' as never, {
    bindings: () => {
      if (mode === 'throw_bindings') throw new Error('bind boom')
      return [
        { role: { name: 'reader', resource: 'room' as never, actions: ['room/read', 'room/write', 'event:tick'] }, resource: room1, condition: ({ action, args }) => (action === 'room/write' && args?.denied === true ? { kind: 'deny', reason: 'locked' } : { kind: 'allow' }) },
        { role: { name: 'cond-err', resource: 'room' as never, actions: ['room/fail'] }, resource: room1, condition: () => { throw new Error('cond boom') } },
      ]
    },
    explain: ({ action }) => (action === 'room/delete' ? 'no-delete' : undefined),
  })

  const dupErr = catchMsg(() => ra.registerPolicy('guest' as never, { bindings: () => [] }))
  const dRead = ra.decide({ principal: guest as never, action: 'room/read', resources: [room1] })
  const dMulti = ra.decide({ principal: guest as never, action: 'room/read', resources: [room1, room2] })
  const dCondDeny = ra.decide({ principal: guest as never, action: 'room/write', resources: [room1], args: { denied: true } })
  const dExplain = ra.decide({ principal: guest as never, action: 'room/delete', resources: [room1] })
  const dCondErr = ra.decide({ principal: guest as never, action: 'room/fail', resources: [room1] })
  const dCondErr2 = ra.decide({ principal: guest as never, action: 'room/fail', resources: [room1] })
  const warnsBeforeInv = warns.length
  ra.invalidate()
  mode = 'throw_bindings'
  const dBindErr = ra.decide({ principal: guest as never, action: 'room/read', resources: [room1] })

  emit(cid, 1, 'decide_and_errors', {
    snapKey: REMOTE_ACCESS_SNAPSHOT_KEY,
    allowOwner,
    allowFollow,
    noPolicy,
    dupErr,
    dRead,
    dMulti,
    dCondDeny,
    dExplain,
    dCondErr,
    dCondErr2,
    warnsBeforeInv,
    warnsAfterInv: warns.length,
    dBindErr,
  })

  mode = 'ok'
  ra.invalidate()
  const outsideAllows = ra.allows(room1)
  const guestCtx = ctx.extend({
    invocation: { request: { namespace: 'room', method: 'read' }, peer: { principal: guest } },
  } as never)
  const guestAllowsR1 = (guestCtx as unknown as { remoteAccess: RemoteAccessService }).remoteAccess.allows(room1)
  const guestAllowsR2 = (guestCtx as unknown as { remoteAccess: RemoteAccessService }).remoteAccess.allows(room2)
  disp()
  const afterDisposeAllows = (guestCtx as unknown as { remoteAccess: RemoteAccessService }).remoteAccess.allows(room1)

  emit(cid, 2, 'allows', {
    outsideAllows,
    guestAllowsR1,
    guestAllowsR2,
    afterDisposeAllows,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_snapshot_and_follow'
  const ctx = new Context()
  const ra = new RemoteAccessService(ctx)
  const guest = { kind: 'guest', b: 2, a: 1 }
  const room1 = { kind: 'room' as never, id: 'r1' } as never
  const room2 = { kind: 'room' as never, id: 'r2' } as never
  let phase = 1

  const disp = ra.registerPolicy('guest' as never, {
    bindings: () => {
      if (phase === 1) {
        return [
          { role: { name: 'r', resource: 'room' as never, actions: ['room/z', 'room/a', 'event:hidden'] }, resource: room1 },
          { role: { name: 'empty', resource: 'room' as never, actions: ['event:only'] }, resource: room2 },
        ]
      }
      if (phase === 2) {
        return [
          { role: { name: 'r', resource: 'room' as never, actions: ['room/a', 'room/m'] }, resource: room1 },
          { role: { name: 'r2', resource: 'room' as never, actions: ['room/new'] }, resource: room2 },
        ]
      }
      return [{ role: { name: 'r2', resource: 'room' as never, actions: ['room/new'] }, resource: room2 }]
    },
  })

  const ownerSnap = ra.snapshotFor({ kind: 'owner' })
  const guestSnap = ra.snapshotFor(guest as never)

  const preAc = new AbortController()
  preAc.abort(new Error('pre-aborted'))
  let preAbortErr = 'NO_ERR'
  try {
    for await (const _f of ra.follow(preAc.signal)) { /* noop */ }
  } catch (e) {
    preAbortErr = e instanceof Error ? e.message : String(e)
  }

  emit(cid, 1, 'snapshots', { ownerSnap, guestSnap, preAbortErr })

  const guestCtx = ctx.extend({
    invocation: { request: { namespace: 'remoteAccess', method: 'follow' }, peer: { principal: guest } },
  } as never)
  const ac = new AbortController()
  const it = (guestCtx as unknown as { remoteAccess: RemoteAccessService }).remoteAccess.follow(ac.signal)[Symbol.asyncIterator]()
  const f1 = await it.next()
  phase = 2
  ra.invalidate({ a: 1, b: 2, kind: 'guest' } as never)
  const f2 = await it.next()
  const f3 = await it.next()
  phase = 3
  ra.invalidate()
  const f4 = await it.next()
  ac.abort()
  const f5 = await it.next()
  disp()

  emit(cid, 2, 'follow_deltas', {
    f1: f1.value,
    f2: f2.value,
    f3: f3.value,
    f4: f4.value,
    f5Done: f5.done,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_client_state_and_parse'
  const pUndef = parseInjectedBaseline(undefined)
  const pOwner = parseInjectedBaseline({ type: 'baseline', owner: true })
  const badTypeErr = catchMsg(() => parseInjectedBaseline({ type: 'upsert' }))
  const badGrantErr = catchMsg(() => parseInjectedBaseline({ type: 'baseline', owner: false, grants: [{ resource: { kind: 'room' }, actions: [] }] }))

  const state = new ClientAccessState()
  const g1 = state.global('session/list')
  const g2 = state.global('session/list')
  const r1 = state.resource('room', 'x', 'room/read')
  const closedSnap = [g1.getSnapshot(), r1.getSnapshot()]
  let notified = 0
  const unsub = g1.subscribe(() => { notified += 1 })
  state.replace({
    type: 'baseline',
    owner: false,
    grants: [
      { resource: { kind: 'global' }, actions: ['session/list'] },
      { resource: { kind: 'room', id: 'x' }, actions: ['room/read'] },
    ],
  })
  const grantedSnap = [g1.getSnapshot(), r1.getSnapshot(), state.owner]

  emit(cid, 1, 'parse_and_replace', {
    pUndefUndefined: pUndef === undefined,
    pOwner,
    badTypeErr,
    badGrantErr,
    sameSource: g1 === g2,
    closedSnap,
    grantedSnap,
    notified,
  })

  state.update({ type: 'upsert', grant: { resource: { kind: 'room', id: 'x' }, actions: ['room/write'] } })
  const afterUpsert = [r1.getSnapshot(), state.resource('room', 'x', 'room/write').getSnapshot()]
  state.update({ type: 'remove', resource: { kind: 'room', id: 'x' } })
  const afterRemove = state.resource('room', 'x', 'room/write').getSnapshot()
  unsub()
  state.unavailable()
  const afterUnavailNonOwner = g1.getSnapshot()
  state.replace({ type: 'baseline', owner: true })
  state.unavailable()
  const afterUnavailOwner = [state.owner, g1.getSnapshot()]

  emit(cid, 2, 'update_and_unavailable', {
    afterUpsert,
    afterRemove,
    notifiedAfterUnsub: notified,
    afterUnavailNonOwner,
    afterUnavailOwner,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case4(): Promise<void> {
  const cid = 'case_4_when_allowed_and_mount'
  const ctx = new Context()
  const state = new ClientAccessState({
    type: 'baseline',
    owner: false,
    grants: [{ resource: { kind: 'global' }, actions: ['test/run'] }],
  })
  const log: string[] = []
  const stop = whenAllowed(ctx, state.global('test/run'), () => {
    log.push('install')
    return () => { log.push('dispose') }
  }, 'test.when')
  state.replace({ type: 'baseline', owner: false, grants: [] })
  state.replace({ type: 'baseline', owner: false, grants: [{ resource: { kind: 'global' }, actions: ['test/run'] }] })
  stop()

  const failErr = catchMsg(() => whenAllowed(ctx, state.global('test/run'), () => {
    throw new Error('setup boom')
  }, 'test.fail'))

  emit(cid, 1, 'when_allowed', {
    log,
    failErr,
  })

  const mountCtx = new Context()
  const hooks: Record<string, (k: string) => { getSnapshot: () => boolean }> = {}
  mountCtx.provide('slots', {
    provideRoot: (c: { keyedHooks: Record<string, (k: string) => { getSnapshot: () => boolean }> }) => {
      Object.assign(hooks, c.keyedHooks)
    },
  } as never)

  let pushFrame: ((v: unknown) => void) | undefined
  let failStream: ((e: unknown) => void) | undefined
  let followCalls = 0
  let endedTrueMsg = ''
  let endedFalseMsg = ''
  mountCtx.provide('remote', {
    $mount: async () => async () => {},
    $stream: (opts: { open: (sig: AbortSignal) => AsyncIterable<unknown>; ended: (accepted: boolean) => Error }) => {
      const ac = new AbortController()
      opts.open(ac.signal)
      endedTrueMsg = opts.ended(true).message
      endedFalseMsg = opts.ended(false).message
      const q: unknown[] = []
      let wake: (() => void) | undefined
      let failed: unknown
      let hasFailed = false
      pushFrame = (v) => { q.push(v); wake?.(); wake = undefined }
      failStream = (e) => { hasFailed = true; failed = e; wake?.(); wake = undefined }
      return {
        [Symbol.asyncIterator]: () => ({
          next: async () => {
            while (q.length === 0 && !hasFailed) {
              await new Promise<void>((r) => { wake = r })
            }
            if (q.length > 0) return { value: { generation: 1, value: q.shift(), signal: ac.signal, accept: () => {} }, done: false }
            throw failed
          },
          return: async () => ({ value: undefined, done: true }),
        }),
        dispose: async () => {},
      }
    },
    'remoteAccess': { follow: () => { followCalls += 1; return (async function *() {})() } },
  } as never)
  mountCtx.provide('remote.remoteAccess', {} as never)

  const unmount = await mountAccess(mountCtx, { package: '@test/ra', descriptors: [] }, {
    type: 'baseline',
    owner: false,
    grants: [{ resource: { kind: 'global' }, actions: ['session/list'] }],
  })
  await flush()
  const initialHook = hooks.remoteAccess!('session/list').getSnapshot()
  const raSvc = (mountCtx as unknown as { remoteAccess: { source: (k: string, i: string, a: string) => { getSnapshot: () => boolean } } }).remoteAccess
  pushFrame!({ type: 'baseline', owner: false, grants: [{ resource: { kind: 'room', id: 'z' }, actions: ['room/ok'] }] })
  await flush()
  const afterBase = [hooks.remoteAccess!('session/list').getSnapshot(), raSvc.source('room', 'z', 'room/ok').getSnapshot()]
  failStream!(new Error('terminal'))
  await flush()
  const afterFail = raSvc.source('room', 'z', 'room/ok').getSnapshot()
  await unmount()

  emit(cid, 2, 'mount_access', {
    initialHook,
    afterBase,
    afterFail,
    followCalls,
    endedTrueMsg,
    endedFalseMsg,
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
