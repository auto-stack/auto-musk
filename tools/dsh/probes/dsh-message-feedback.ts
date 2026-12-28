// Behavioral trace probe for PLAN-160 (`@deepseek-ai/dsh-message-feedback`).
import { Context } from '@deepseek-ai/cordis'
import { createAssistantMessage, createUserMessage } from '@deepseek-ai/dsh-llm'
import type { MessageId } from '@deepseek-ai/dsh-llm/brand'
import SessionStore, { SESSION_FORMAT_VERSION, Session, SessionId, SessionSeq, type SessionEvent } from '@deepseek-ai/dsh-session'
import SessionPersistence, {
  SessionPersistenceNotFoundError,
  SessionPersistenceRevision,
  type SessionAccess,
  type SessionHandle,
  type SessionPersistenceSnapshot,
} from '@deepseek-ai/dsh-session-persistence'
import { remoteMethods } from '@deepseek-ai/dsh-typert-protocol'
import MessageFeedbackService, { type Config } from '@deepseek-ai/dsh-message-feedback'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function appendFixture(session: ReturnType<SessionStore['create']>) {
  session.append('turn/start', { turn: 1 })
  session.append('step/start', { turn: 1, step: 1 })
  const user = createUserMessage({ content: [{ type: 'text', text: 'Question' }], source: { kind: 'user' } })
  session.append('user/message', user, { surfaceOp: 'append' })
  const first = createAssistantMessage({ content: [{ type: 'text', text: 'First answer' }], source: { provider: 'test', model: 'test' } })
  session.append('assistant/message', { stream: [], turn: 1, step: 1, message: first }, { surfaceOp: 'append' })
  const empty = createAssistantMessage({ content: [], source: { provider: 'test', model: 'test' } })
  session.append('assistant/message', { stream: [], turn: 1, step: 1, message: empty }, { surfaceOp: 'append' })
  session.append('step/end', { turn: 1, step: 1 })
  session.append('turn/end', { turn: 1, reason: { kind: 'completed' } })
  return { userId: user.id, firstId: first.id, emptyId: empty.id }
}

interface Stored {
  meta: { version: number; id: SessionId; createdAt: number; isSeeded: boolean; cwd?: string }
  events: SessionEvent[]
}

class ProbePersistence extends SessionPersistence {
  durable = new Map<SessionId, Stored>()
  closeCalls = 0
  async create(header: Stored['meta']): Promise<SessionHandle> {
    const s: Stored = { meta: header, events: [] }
    this.durable.set(header.id, s)
    return this.makeHandle(s, 'write')
  }
  async flush(): Promise<void> {}
  async open(id: SessionId, access: SessionAccess): Promise<SessionHandle> {
    const s = this.durable.get(id)
    if (s === undefined) throw new SessionPersistenceNotFoundError(id)
    return this.makeHandle(s, access)
  }
  async stat(id: SessionId): Promise<SessionPersistenceSnapshot | undefined> {
    const s = this.durable.get(id)
    if (s === undefined) return undefined
    return { header: s.meta, revision: SessionPersistenceRevision(`p:${id}:${s.events.length}`) }
  }
  async list(): Promise<SessionPersistenceSnapshot[]> {
    return [...this.durable.entries()].map(([id, s]) => ({
      header: s.meta,
      revision: SessionPersistenceRevision(`p:${id}:${s.events.length}`),
    }))
  }
  async delete(id: SessionId): Promise<void> { this.durable.delete(id) }
  persist(session: ReturnType<SessionStore['create']>): void {
    this.durable.set(session.id, { meta: session.header, events: [...session.snapshotEvents()] })
  }
  private makeHandle(stored: Stored, access: SessionAccess): SessionHandle {
    let closed = false
    return {
      header: stored.meta,
      access,
      inheritedEventCount: 0,
      read: async (offset = 0, limit?: number) => {
        if (closed) throw new Error('closed')
        const start = Math.max(0, offset)
        const end = limit === undefined ? stored.events.length : start + limit
        return { events: stored.events.slice(start, end), nextOffset: Math.min(end, stored.events.length), eof: end >= stored.events.length }
      },
      append: async (events: readonly SessionEvent[]) => {
        if (closed) throw new Error('closed')
        stored.events = [...stored.events, ...events]
      },
      flush: async () => { if (closed) throw new Error('closed') },
      close: async () => { if (!closed) { closed = true; this.closeCalls += 1 } },
    } as unknown as SessionHandle
  }
}

function normItem(item: unknown, labelMap?: Record<string, string>) {
  if (item === null || typeof item !== 'object') return item
  const rec = item as Record<string, unknown>
  const rawMid = rec.messageId as string
  return {
    messageId: labelMap?.[rawMid] ?? rawMid,
    rating: rec.rating,
    ...(rec.note === undefined ? {} : { note: rec.note }),
    ...(rec.category === undefined ? {} : { category: rec.category }),
    hasVersion: typeof rec.version === 'string' && rec.version.length === 36,
    hasCreatedAt: typeof rec.createdAt === 'number' && Number.isSafeInteger(rec.createdAt) && rec.createdAt > 0,
    hasUpdatedAt: typeof rec.updatedAt === 'number' && Number.isSafeInteger(rec.updatedAt) && rec.updatedAt >= (rec.createdAt as number),
  }
}

function normTarget(res: unknown, labelMap: Record<string, string>) {
  if (res === null || typeof res !== 'object') return res
  const r = res as { ok: boolean; error?: { code: string; sessionId: string; messageId: string } }
  if (!r.ok && r.error) {
    return {
      ok: false,
      error: {
        code: r.error.code,
        sessionId: r.error.sessionId,
        messageId: labelMap[r.error.messageId] ?? r.error.messageId,
      },
    }
  }
  return res
}

async function case1(): Promise<void> {
  const cid = 'case_1_metadata_and_validation_errors'
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  await ctx.plugin(ProbePersistence)
  const cfg: Config = { maxNoteBytes: 6 }
  const svc = new MessageFeedbackService(ctx, cfg)
  let badConfigThrew = false
  try {
    const ctx2 = new Context()
    new MessageFeedbackService(ctx2, { maxNoteBytes: 0 })
  } catch (err) {
    badConfigThrew = err instanceof TypeError && String(err.message).includes('positive safe integer')
  }
  const missList = await svc.list({ sessionId: SessionId('missing-1') })
  const blank = await svc.put({ sessionId: SessionId('missing-1'), messageId: 'm1' as MessageId, rating: 'positive', note: '  \t ', ifVersion: null })
  const tooLarge = await svc.put({ sessionId: SessionId('missing-1'), messageId: 'm1' as MessageId, rating: 'positive', note: '你好!', ifVersion: null })
  emit(cid, 1, 'metadata', {
    namespace: svc.typertRemote.namespace,
    methods: remoteMethods(svc),
    inject: MessageFeedbackService.inject,
    badConfigThrew,
  })
  emit(cid, 2, 'validation_errors', {
    missList,
    blank,
    tooLarge,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_live_crud_and_conflicts'
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  await ctx.plugin(ProbePersistence)
  const persistence = ctx.sessionPersistence as unknown as ProbePersistence
  await ctx.plugin(MessageFeedbackService, { maxNoteBytes: 64 })
  const session = ctx.sessions.create(SessionId('live-crud'))
  const fixture = appendFixture(session)
  ctx.on('session/flush', () => { persistence.persist(session) })

  const badTarget = await ctx.messageFeedback.put({ sessionId: session.id, messageId: fixture.userId, rating: 'positive', ifVersion: null })
  const emptyTarget = await ctx.messageFeedback.put({ sessionId: session.id, messageId: fixture.emptyId, rating: 'positive', ifVersion: null })
  const created = await ctx.messageFeedback.put({
    sessionId: session.id,
    messageId: fixture.firstId,
    rating: 'positive',
    note: 'helpful',
    category: 'task-result',
    ifVersion: null,
  })
  if (!created.ok) throw new Error('expected create ok')
  const noop = await ctx.messageFeedback.put({
    sessionId: session.id,
    messageId: fixture.firstId,
    rating: 'positive',
    note: 'helpful',
    category: 'task-result',
    ifVersion: created.value.version,
  })
  const conflict = await ctx.messageFeedback.put({
    sessionId: session.id,
    messageId: fixture.firstId,
    rating: 'negative',
    ifVersion: null,
  })
  const updated = await ctx.messageFeedback.put({
    sessionId: session.id,
    messageId: fixture.firstId,
    rating: 'negative',
    category: 'other',
    ifVersion: created.value.version,
  })
  if (!updated.ok) throw new Error('expected update ok')
  const listed = await ctx.messageFeedback.list({ sessionId: session.id })
  const deleted = await ctx.messageFeedback.delete({
    sessionId: session.id,
    messageId: fixture.firstId,
    ifVersion: updated.value.version,
  })
  const retryDel = await ctx.messageFeedback.delete({
    sessionId: session.id,
    messageId: fixture.firstId,
    ifVersion: updated.value.version,
  })
  const afterDel = await ctx.messageFeedback.list({ sessionId: session.id })
  const feedbackTypes = session.snapshotEvents()
    .map(ev => ev.type)
    .filter(t => t.startsWith('feedback/'))

  const labels: Record<string, string> = {
    [fixture.userId]: 'user',
    [fixture.firstId]: 'first',
    [fixture.emptyId]: 'empty',
  }
  emit(cid, 1, 'targets_and_crud', {
    badTarget: normTarget(badTarget, labels),
    emptyTarget: normTarget(emptyTarget, labels),
    createdOk: created.ok,
    createdItem: normItem(created.value, labels),
    noopSameVersion: noop.ok && noop.value.version === created.value.version,
    conflictCode: conflict.ok ? null : conflict.error.code,
    conflictSameCurrent: !conflict.ok && conflict.error.code === 'version-conflict'
      && conflict.error.current?.version === created.value.version,
    updatedVersionChanged: updated.value.version !== created.value.version,
    updatedItem: normItem(updated.value, labels),
  })
  emit(cid, 2, 'list_and_delete', {
    listedCount: listed.ok ? listed.value.items.length : -1,
    deleted,
    retryDel,
    afterDel,
    feedbackTypes,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_cold_commit_and_malformed'
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  await ctx.plugin(ProbePersistence)
  const persistence = ctx.sessionPersistence as unknown as ProbePersistence
  await ctx.plugin(MessageFeedbackService, { maxNoteBytes: 64 })
  const committed: Array<{ metaId: string; lastType: string }> = []
  ctx.on('feedback/committed', (inspection) => {
    committed.push({
      metaId: inspection.meta.id,
      lastType: inspection.events.at(-1)!.type,
    })
  })
  const coldId = SessionId('cold-1')
  const cold = Session.create(coldId, [], {
    version: SESSION_FORMAT_VERSION,
    id: coldId,
    createdAt: 1_700_000_000_000,
    isSeeded: false,
  })
  const fixture = appendFixture(cold)
  persistence.persist(cold)
  const coldLabels: Record<string, string> = {
    [fixture.userId]: 'user',
    [fixture.firstId]: 'first',
    [fixture.emptyId]: 'empty',
  }

  const putRes = await ctx.messageFeedback.put({
    sessionId: SessionId('cold-1'),
    messageId: fixture.firstId,
    rating: 'positive',
    note: 'cold ok',
    ifVersion: null,
  })
  const durable = persistence.durable.get(SessionId('cold-1'))!
  durable.events.push({
    type: 'feedback/message-put',
    data: { sessionId: 'cold-1', item: { messageId: 'm', rating: 'neutral', version: 'bad', createdAt: 1, updatedAt: 1 } },
    seq: SessionSeq(durable.events.length),
    time: 1,
  } as SessionEvent)
  let malformedThrew = false
  try {
    await ctx.messageFeedback.list({ sessionId: SessionId('cold-1') })
  } catch {
    malformedThrew = true
  }
  emit(cid, 1, 'cold_commit', {
    putOk: putRes.ok,
    putItem: putRes.ok ? normItem(putRes.value, coldLabels) : null,
    committed,
  })
  emit(cid, 2, 'malformed_payload', {
    malformedThrew,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  console.log('ALL_SPEC_PASS|3')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
