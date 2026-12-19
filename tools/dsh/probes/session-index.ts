import assert from 'node:assert/strict'
import { Context } from '@deepseek-ai/cordis'
import SessionStore, {
  adoptSessionEvent,
  appendPluginRecord,
  pluginRecordOf,
  Session,
  SESSION_FORMAT_VERSION,
  SessionForkError,
  SessionId,
  SessionLogOffset,
  SessionPreparation,
  SessionSeq,
  snapshotSessionEvent,
} from '@deepseek-ai/dsh-session'
import type { SessionEvent, SessionHeader } from '@deepseek-ai/dsh-session'

const rawStdoutLog = console.log.bind(console)

function trace(c: string, step: number, op: string, payload: Record<string, unknown>): void {
  rawStdoutLog(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string): void {
  rawStdoutLog(`CASE_PASS|${c}`)
}

function errMsg(fn: () => unknown): string {
  try {
    fn()
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
  assert.fail('expected call to throw')
}

function forkErrInfo(fn: () => unknown): { name: string; code: string } {
  try {
    fn()
  } catch (err) {
    if (err instanceof SessionForkError) {
      return { name: err.name, code: err.code }
    }
    throw err
  }
  assert.fail('expected SessionForkError')
}

function userEv(seq: number, text: string): SessionEvent {
  return {
    type: 'user/message',
    seq: SessionSeq(seq),
    time: 100 + seq,
    surfaceOp: 'append',
    data: { id: `u-${seq}`, role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text }] },
  } as unknown as SessionEvent
}

function case1(): void {
  const c = 'case_1_v01_session_create_restore_and_preparation'
  const seed = [userEv(0, 'hello')]
  const s = Session.create(SessionId('s-1'), seed)
  const relCwdErr = errMsg(() => Session.create(SessionId('s-bad'), [], {
    version: SESSION_FORMAT_VERSION,
    id: SessionId('s-bad'),
    createdAt: 1,
    cwd: 'relative/path',
    isSeeded: false,
  }))
  const badVerErr = errMsg(() => Session.create(SessionId('s-v'), [], {
    version: 3,
    id: SessionId('s-v'),
    createdAt: 1,
    isSeeded: false,
  } as unknown as SessionHeader))
  const restoredHdr: SessionHeader = {
    version: SESSION_FORMAT_VERSION,
    id: SessionId('s-r'),
    createdAt: 10,
    cwd: '/work',
    isSeeded: true,
  }
  const sr = Session.fromRestore(
    SessionId('s-r'),
    [userEv(0, 'restored')],
    restoredHdr,
    SessionLogOffset(1),
    'detached',
  )
  trace(c, 1, 'session_create_and_restore', {
    sId: s.id,
    sFirstLive: s.firstLiveSeq,
    sSeq: s.seq,
    sEndSeedType: s.eventAt(SessionSeq(1))?.type ?? null,
    relCwdErr,
    badVerErr,
    srFirstLive: sr.firstLiveSeq,
    srInh: sr.inheritedEventCount,
    srSeq: sr.seq,
  })

  const rawEv = userEv(0, 'snap')
  const snapped = snapshotSessionEvent(rawEv)
  const adopted = adoptSessionEvent(userEv(1, 'adopt'))
  const badRoleErr = errMsg(() => adoptSessionEvent({
    type: 'system/message',
    seq: SessionSeq(0),
    time: 10,
    surfaceOp: 'append',
    data: { message: { id: 'm1', role: 'user', source: { kind: 'system-prompt' }, content: [] } },
  } as unknown as SessionEvent))
  let released = 0
  const prep = SessionPreparation.create(s, { release: () => { released += 1 } })
  prep[Symbol.dispose]()
  prep[Symbol.dispose]()
  trace(c, 2, 'adopt_snapshot_and_preparation', {
    snappedFrozen: Object.isFrozen((snapped as { data: unknown }).data),
    snappedNotSame: snapped !== rawEv,
    adoptedFrozen: Object.isFrozen((adopted as { data: { message: unknown } }).data),
    badRoleErr,
    prepSameSession: prep.session === s,
    releasedCount: released,
  })
  casePass(c)
}

function case2(): void {
  const c = 'case_2_v02_append_plugin_records_and_derived_caches'
  const s = Session.create(SessionId('s-cache'))
  const batch = s.append([
    ['turn/start', { turn: 1 }],
    ['request/header', { header: { config: { provider: 'mock', model: 'm1' } }, reason: 'initial' }],
    ['request/context', { provider: 'mock', model: 'm1' }],
    ['user/message', { id: 'u-1', role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'hi' }] }, { surfaceOp: 'append' }],
  ] as unknown as Parameters<Session['append']>[0])
  const pSeq = appendPluginRecord(s, 'plugin:demo/note' as never, { ok: true } as never)
  const pRec = pluginRecordOf(s.eventAt(pSeq)!)
  const badPluginErr = errMsg(() => appendPluginRecord(s, 'Bad/Name' as never, {} as never))
  trace(c, 1, 'append_batch_and_plugin_record', {
    batchLen: batch.length,
    seqAfter: s.seq,
    pSeq,
    pRecType: pRec?.type ?? null,
    pRecOk: (pRec?.data as { ok?: boolean } | undefined)?.ok ?? null,
    nonPluginUndef: pluginRecordOf(s.eventAt(SessionSeq(0))!) === undefined,
    badPluginErr,
  })

  const hdr = s.requestHeader()
  const rctx = s.requestContext()
  const th = s.toolHistory()
  const msgs = s.deriveMessages()
  trace(c, 2, 'cached_folds_and_derived_messages', {
    hdrModel: hdr?.config.model ?? null,
    hdrFrozen: Object.isFrozen(hdr),
    ctxProvider: (rctx as { provider?: string } | undefined)?.provider ?? null,
    thToolsLen: th.tools.length,
    derivedLen: msgs.length,
    derivedFirstId: msgs[0]?.id ?? null,
    derivedFrozen: Object.isFrozen(msgs[0]),
  })
  casePass(c)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_store_lifecycle_rollback_and_flush'
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  const unentered = ctx.sessions.prepare(SessionId('unentered'))
  const unenteredErr = errMsg(() => unentered.append('turn/start', { turn: 1 }))
  const eventsSeen: string[] = []
  let disposedId: string | null = null
  ctx.on('session/created', (sess) => { eventsSeen.push(`created:${sess.id}`) })
  ctx.on('session/disposed', (sess) => { disposedId = sess.id; eventsSeen.push(`disposed:${sess.id}`) })
  const live = ctx.sessions.create(SessionId('live-1'))
  const dupErr = errMsg(() => ctx.sessions.create(SessionId('live-1')))
  const listedIds = ctx.sessions.list().map(x => x.id)
  const getOk = ctx.sessions.get(SessionId('live-1')) === live

  const ctxRb = new Context()
  await ctxRb.plugin(SessionStore)
  let rbDisposed = false
  ctxRb.on('session/disposed', () => { rbDisposed = true })
  ctxRb.on('session/created', () => { throw new Error('veto create') })
  const rbErr = errMsg(() => ctxRb.sessions.create(SessionId('rb-1')))
  trace(c, 1, 'store_lifecycle_and_rollback', {
    unenteredErr,
    dupErr,
    listedIds,
    getOk,
    rbErr,
    rbDisposed,
    rbStillPresent: ctxRb.sessions.get(SessionId('rb-1')) !== undefined,
  })

  const emptyFlush = await ctx.sessions.flush(live)
  const settled: string[] = []
  ctx.on('session/flush', async () => { settled.push('first'); throw new Error('flush-fail-1') })
  ctx.on('session/flush', async () => { settled.push('second') })
  let flushErr = ''
  try {
    await ctx.sessions.flush(live)
  } catch (err) {
    flushErr = err instanceof Error ? err.message : String(err)
  }
  const child = await ctx.plugin((inner) => {
    inner.on('session/event', (_s, ev) => { eventsSeen.push(`ev:${ev.type}`) })
  })
  live.append('turn/start', { turn: 1 })
  await child.dispose()
  trace(c, 2, 'flush_allsettled_and_events', {
    emptyFlush,
    settled,
    flushErr,
    eventsSeen,
    disposedIdBefore: disposedId,
  })
  casePass(c)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_fork_errors_and_message_projections'
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  const src = ctx.sessions.create(SessionId('src-1'), { meta: { cwd: '/repo', isSeeded: false } })
  src.append('turn/start', { turn: 1 })
  src.append('step/start', { turn: 1, step: 1 })
  const forked = ctx.sessions.fork(src, SessionSeq(1), SessionId('child-1'))
  const detached = Session.create(SessionId('src-1'))
  const eNotFound = forkErrInfo(() => ctx.sessions.fork(SessionId('ghost')))
  const eNotLive = forkErrInfo(() => ctx.sessions.fork(detached))
  const eExists = forkErrInfo(() => ctx.sessions.fork(src, undefined, SessionId('child-1')))
  const eBadBnd = forkErrInfo(() => ctx.sessions.fork(src, SessionSeq(99)))
  trace(c, 1, 'fork_open_turn_and_errors', {
    forkedInh: forked.inheritedEventCount,
    forkedSeq: forked.seq,
    forkedOwnCount: forked.ownEvents().length,
    isOwn0: forked.isOwnSeq(SessionSeq(0)),
    isOwn2: forked.isOwnSeq(SessionSeq(2)),
    forkedEndSeedType: forked.eventAt(SessionSeq(2))?.type ?? null,
    forkedTurnEndReason: (forked.eventAt(SessionSeq(4)) as SessionEvent<'turn/end'> | undefined)?.data.reason.kind ?? null,
    eNotFound,
    eNotLive,
    eExists,
    eBadBnd,
  })

  const proj = { type: 'image/offload' as SessionEvent['type'], project: () => new Map() }
  const offProj = ctx.sessions.registerMessageProjection(proj)
  const dupProjErr = errMsg(() => ctx.sessions.registerMessageProjection(proj))
  const lenWithProj = ctx.sessions.messageProjections.length
  await offProj()
  const lenAfterDispose = ctx.sessions.messageProjections.length
  trace(c, 2, 'register_message_projection', {
    dupProjErr,
    lenWithProj,
    lenAfterDispose,
  })
  casePass(c)
}

async function main(): Promise<void> {
  case1()
  case2()
  await case3()
  await case4()
  rawStdoutLog('ALL_SPEC_PASS|4')
}

main()
