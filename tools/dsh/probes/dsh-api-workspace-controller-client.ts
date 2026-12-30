import { Context, Service } from './rc/vendor/cordis/src/index.ts'
import { RemoteError } from './rc/packages/typert/protocol/src/index.ts'
import { RemoteStreamCarrierError } from './rc/packages/api/gateway/src/client/index.ts'
import {
  ClientWorkspaceModel,
  WorkspaceArchiveError,
  WorkspaceController,
  WorkspaceCreateError,
  apply,
  createWorkspaceStateStream,
  inject,
} from './rc/packages/api/workspace-controller/src/client/index.ts'
import { WorkspaceId } from './rc/packages/workspace/workspace/src/index.ts'
import type { WorkspaceView } from './rc/packages/api/workspace-controller/src/types.ts'

function emit(cid: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: cid, step, op, ...fields })}`)
}

async function flush(): Promise<void> {
  for (let i = 0; i < 16; i += 1) await Promise.resolve()
}

function ws(id: string, title: string, updatedAt: string, sids: string[] = []): WorkspaceView {
  return {
    workspaceId: WorkspaceId(id),
    path: `/p/${id}`,
    title,
    sessionIds: sids as never,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt,
  }
}

function okRes<T>(value: T) {
  return { ok: true as const, value }
}

function errRes(code: string, message: string) {
  return { ok: false as const, error: { code, message, details: {} } }
}

function defer<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => { resolve = r })
  return { promise, resolve }
}

async function case1(): Promise<void> {
  const cid = 'case_1_model_baseline_upsert_and_batching'
  const remote = {
    create: async () => okRes({ workspace: ws('w3', 'three', '2026-01-03T00:00:00.000Z'), created: true }),
    delete: async () => okRes({ deleted: true as const }),
  }
  const model = new ClientWorkspaceModel(remote as never)
  const initSnap = model.getSnapshot()
  let notifies = 0
  const off = model.subscribe(() => { notifies += 1 })
  model.replaceBaseline({
    items: [ws('w1', 'one', '2026-01-02T00:00:00.000Z', ['s1']), ws('w2', 'two', '2026-01-02T00:00:00.000Z')],
    archivedSessionIds: ['sa'] as never,
    pinnedSessionIds: ['s1'] as never,
  })
  model.upsertView(ws('w1', 'one-stale', '2026-01-01T00:00:00.000Z'))
  const w1TitleAfterStale = model.getSnapshot().items.find(x => x.workspaceId === 'w1')?.title ?? ''
  model.upsertView(ws('w1', 'one-fresh', '2026-01-05T00:00:00.000Z'))
  const notifiesSync = notifies
  await flush()
  const notifiesAfterFlush = notifies
  const snap1 = model.getSnapshot()
  emit(cid, 1, 'baseline_batching_and_ts_race', {
    initState: initSnap.state,
    initPhase: initSnap.phase,
    notifiesSync,
    notifiesAfterFlush,
    state: snap1.state,
    phase: snap1.phase,
    itemIds: snap1.items.map(x => x.workspaceId),
    w1TitleAfterStale,
    w1Title: snap1.items.find(x => x.workspaceId === 'w1')?.title ?? '',
    archived: snap1.archivedSessionIds,
    pinned: snap1.pinnedSessionIds,
  })

  const notifiesBeforeDel = notifies
  await model.delete(WorkspaceId('w2'))
  const notifiesAfterDelSync = notifies - notifiesBeforeDel
  model.upsertView(ws('w2', 'zombie', '2026-12-31T00:00:00.000Z'))
  await model.create({ path: '/p/w3' })
  await flush()
  off()
  const snap2 = model.getSnapshot()
  emit(cid, 2, 'delete_immediate_tombstone_and_create', {
    notifiesAfterDelSync,
    itemIds: snap2.items.map(x => x.workspaceId),
    hasW2: snap2.items.some(x => x.workspaceId === 'w2'),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_model_order_archive_pin_races'
  const dOrd1 = defer<ReturnType<typeof okRes<{ workspaceIds: WorkspaceId[] }>>>()
  const dArch1 = defer<ReturnType<typeof okRes<{ archivedSessionIds: string[] }>>>()
  const dPin1 = defer<ReturnType<typeof okRes<{ pinnedSessionIds: string[] }>>>()
  const remote = {
    insertBefore: () => dOrd1.promise,
    archiveSession: () => dArch1.promise,
    unarchiveSession: async () => okRes({ archivedSessionIds: [] }),
    pinSession: () => dPin1.promise,
    unpinSession: async () => okRes({ pinnedSessionIds: ['s2'] }),
  }
  const model = new ClientWorkspaceModel(remote as never)
  model.replaceBaseline({
    items: [ws('w1', 'one', '2026-01-01T00:00:00.000Z'), ws('w2', 'two', '2026-01-01T00:00:00.000Z')],
    archivedSessionIds: [] as never,
    pinnedSessionIds: ['s1', 's2'] as never,
  })
  await flush()
  const pOrd = model.insertBefore(WorkspaceId('w2'), WorkspaceId('w1'))
  const optimisticIds = model.getSnapshot().items.map(x => x.workspaceId)
  // Stream pushes authoritative order before stale unary reply resolves
  model.replaceOrder([WorkspaceId('w1'), WorkspaceId('w2')])
  dOrd1.resolve(okRes({ workspaceIds: [WorkspaceId('w2'), WorkspaceId('w1')] }))
  await pOrd
  await flush()
  const afterStaleOrderIds = model.getSnapshot().items.map(x => x.workspaceId)

  const pArch = model.archiveSession('s1' as never, { stopActivity: true })
  dArch1.resolve(okRes({ archivedSessionIds: ['s1'] }))
  await pArch
  await flush()
  const snapArch = model.getSnapshot()

  const pPin = model.pinSession('s3' as never)
  model.replacePinned(['s9'] as never)
  dPin1.resolve(okRes({ pinnedSessionIds: ['s3', 's9'] }))
  await pPin
  await flush()
  const afterStalePin = model.getSnapshot().pinnedSessionIds
  emit(cid, 1, 'order_archive_pin_races', {
    optimisticIds,
    afterStaleOrderIds,
    archivedAfterArchive: snapArch.archivedSessionIds,
    pinnedAfterArchive: snapArch.pinnedSessionIds,
    afterStalePin,
  })

  model.handleCarrierFailure()
  await flush()
  const carrierSnap = model.getSnapshot()
  model.handleStreamFailure(new RemoteError('gateway/forbidden', 'nope', {}))
  await flush()
  const streamErrSnap = model.getSnapshot()
  let nonRemoteRethrew = false
  try {
    model.handleStreamFailure(new Error('bug'))
  } catch (e) {
    nonRemoteRethrew = e instanceof Error && e.message === 'bug'
  }
  emit(cid, 2, 'carrier_and_stream_failures', {
    carrierState: carrierSnap.state,
    carrierError: carrierSnap.error,
    streamState: streamErrSnap.state,
    streamErrCode: streamErrSnap.error?.code ?? '',
    nonRemoteRethrew,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_client_service_facade_and_errors'
  const remote = {
    create: async (inp: { path: string }) => inp.path === '/bad'
      ? errRes('workspace/invalid-path', 'bad path')
      : okRes({ workspace: ws('w1', 'one', '2026-01-01T00:00:00.000Z'), created: true }),
    initializeDefault: async () => okRes(undefined),
    rename: async (_r: unknown) => errRes('workspace/name-conflict', 'dup'),
    delete: async () => errRes('workspace/not-found', 'gone'),
    insertBefore: async () => errRes('workspace/not-found', 'missing'),
    archiveSession: async () => errRes('workspace/session-active', 'busy'),
    unarchiveSession: async () => okRes({ archivedSessionIds: [] }),
    pinSession: async () => errRes('gateway/bad-request', 'archived'),
    unpinSession: async () => okRes({ pinnedSessionIds: [] }),
    insertSessionBefore: async () => okRes({ workspace: ws('w1', 'one', '2026-01-02T00:00:00.000Z', ['b', 'a']) }),
  }
  const model = new ClientWorkspaceModel(remote as never)
  const ctx = new Context()
  const svc = new WorkspaceController(ctx, model)

  const created = await svc.create({ path: '/ok' })
  let createErrName = ''
  let createErrMsg = ''
  let createErrIsClass = false
  try {
    await svc.create({ path: '/bad' })
  } catch (e) {
    createErrIsClass = e instanceof WorkspaceCreateError
    createErrName = (e as Error).name
    createErrMsg = (e as Error).message
  }
  const initUndef = await svc.initializeDefault()
  let archErrName = ''
  let archErrMsg = ''
  let archErrIsClass = false
  try {
    await svc.archiveSession('s1' as never)
  } catch (e) {
    archErrIsClass = e instanceof WorkspaceArchiveError
    archErrName = (e as Error).name
    archErrMsg = (e as Error).message
  }
  emit(cid, 1, 'facade_create_and_archive_errors', {
    isService: svc instanceof Service,
    sameListRef: svc.list === model,
    createdId: created.workspaceId,
    createErrIsClass,
    createErrName,
    createErrMsg,
    initUndef: initUndef === undefined,
    archErrIsClass,
    archErrName,
    archErrMsg,
  })

  const captureMsg = async (p: Promise<unknown>) => {
    try { await p; return 'OK' } catch (e) { return (e as Error).message }
  }
  const renameMsg = await captureMsg(svc.rename(WorkspaceId('w1'), 'x'))
  const deleteMsg = await captureMsg(svc.delete(WorkspaceId('w1')))
  const reorderMsg = await captureMsg(svc.insertBefore(WorkspaceId('w1')))
  const pinMsg = await captureMsg(svc.pinSession('s1' as never))
  const moved = await svc.insertSessionBefore(WorkspaceId('w1'), 'b' as never, 'a' as never)
  await svc.unarchiveSession('s1' as never)
  await svc.unpinSession('s1' as never)
  emit(cid, 2, 'facade_command_errors_and_ok', {
    renameMsg,
    deleteMsg,
    reorderMsg,
    pinMsg,
    movedSids: moved.sessionIds,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case4(): Promise<void> {
  const cid = 'case_4_client_stream_and_apply'
  let endedFn: ((accepted: boolean) => Error) | undefined
  let snapCtrl: {
    start: () => void
    dispose: () => Promise<void>
  } | undefined
  const model = new ClientWorkspaceModel({} as never)
  const frames: Array<Record<string, unknown>> = [
    { type: 'baseline', value: { items: [ws('w1', 'one', '2026-01-01T00:00:00.000Z')], archivedSessionIds: [], pinnedSessionIds: [] } },
    { type: 'upsert', workspace: ws('w2', 'two', '2026-01-02T00:00:00.000Z') },
    { type: 'order', workspaceIds: ['w1', 'w2'] },
    { type: 'archived', archivedSessionIds: ['sa'] },
    { type: 'pinned', pinnedSessionIds: ['sp'] },
    { type: 'replace', value: { items: [ws('w2', 'two-rep', '2026-01-03T00:00:00.000Z')], archivedSessionIds: ['sa'], pinnedSessionIds: ['sp'] } },
    { type: 'remove', workspaceId: 'w2' },
  ]
  const fakeRemote = {
    workspace: {
      follow: () => (async function* () { yield* frames })(),
    },
    $stream: (opts: { name: string; open: (s: AbortSignal) => unknown; ended: (accepted: boolean) => Error }) => {
      endedFn = opts.ended
      const stream = {
        start: () => undefined,
        dispose: async () => undefined,
        [Symbol.asyncIterator]: () => {
          let i = 0
          return {
            next: async () => i < frames.length
              ? { done: false, value: { generation: 0, value: frames[i++], accept: () => undefined } }
              : { done: true, value: undefined },
          }
        },
      }
      return stream
    },
  }
  snapCtrl = createWorkspaceStateStream(fakeRemote as never, {
    accept: model,
    carrierFailed: () => { model.handleCarrierFailure() },
    failed: (e) => { model.handleStreamFailure(e) },
  })
  snapCtrl.start()
  await flush()
  const errAccepted = endedFn!(true)
  const errFresh = endedFn!(false)
  const snap1 = model.getSnapshot()
  emit(cid, 1, 'stream_inject_and_ended_errors', {
    inject,
    acceptedIsCarrier: errAccepted instanceof RemoteStreamCarrierError,
    acceptedMsg: errAccepted.message,
    freshIsCarrier: errFresh instanceof RemoteStreamCarrierError,
    freshMsg: errFresh.message,
    stateAfterStream: snap1.state,
    phaseAfterStream: snap1.phase,
    itemsAfterRemove: snap1.items.map(x => x.workspaceId),
    archivedAfterStream: snap1.archivedSessionIds,
    pinnedAfterStream: snap1.pinnedSessionIds,
  })

  let disposed = false
  let effectFn: (() => Promise<void>) | undefined
  const ctx = new Context()
  ctx.provide('remote', {
    workspace: { follow: () => ({ [Symbol.asyncIterator]: () => ({ next: async () => ({ done: true, value: undefined }) }) }) },
    $stream: () => ({
      start: () => undefined,
      dispose: async () => { disposed = true },
      [Symbol.asyncIterator]: () => ({ next: async () => ({ done: true, value: undefined }) }),
    }),
  } as never)
  ctx.provide('remote.workspace', {} as never)
  ctx.effect = ((setup: () => () => Promise<void>) => {
    effectFn = setup()
    return () => undefined
  }) as typeof ctx.effect
  apply(ctx)
  const installed = (ctx as unknown as { workspaces: WorkspaceController }).workspaces
  await effectFn!()
  emit(cid, 2, 'client_apply_and_dispose', {
    hasWorkspaces: installed instanceof Service,
    initState: installed.list.getSnapshot().state,
    disposed,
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
