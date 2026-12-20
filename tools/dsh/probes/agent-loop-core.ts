import { Context } from '@deepseek-ai/cordis'
import { agentEvents, type Agent } from '@deepseek-ai/dsh-agent'
import { createSystemMessage, createUserMessage, freezeMessage } from '@deepseek-ai/dsh-llm'
import SessionStore, { SessionId, type Session, type UserMessage } from '@deepseek-ai/dsh-session'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import { DEFAULT_MAX_PARALLEL_TOOL_CALLS } from './rc/packages/core/agent-loop/src/constants.ts'
import { AssistantStreamAttempt } from './rc/packages/core/agent-loop/src/assistant-stream.ts'
import {
  RuntimeContextProjection,
  SystemPromptProjection,
  type SystemPromptCommit,
} from './rc/packages/core/agent-loop/src/runtime-context.ts'
import {
  inboxProjectionDefinition,
  ReactLoopInbox,
} from './rc/packages/core/agent-loop/src/inbox.ts'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

function captureErrMsg(fn: () => unknown): { msg: string; causeMsg: string | null } {
  try {
    fn()
    return { msg: 'DID_NOT_THROW', causeMsg: null }
  } catch (err) {
    const e = err as { message?: string; cause?: { message?: string } }
    return {
      msg: typeof e?.message === 'string' ? e.message : String(err),
      causeMsg: typeof e?.cause?.message === 'string' ? e.cause.message : null,
    }
  }
}

function stubAgent(rawId: string, ctx: Context, session: Session): Agent {
  const rejectMutation = (): never => {
    throw new Error('unsupported')
  }
  return {
    id: SessionId(rawId),
    options: {},
    session,
    model: {} as Agent['model'],
    inbox: {
      nextTurn: [],
      nextStep: [],
      clear: rejectMutation,
      append: rejectMutation,
      prepend: rejectMutation,
      replace: rejectMutation,
      remove: rejectMutation,
      splice: rejectMutation,
    },
    status: 'idle',
    ctx,
    send: () => {},
    followup: () => {},
    steer: () => {},
    inject: () => {},
    cancel() {},
    runMaintenance: task => task(new AbortController().signal),
    whenIdle: () => Promise.resolve(),
  }
}

function commitSys(session: Session, turn: number, update: SystemPromptCommit | undefined): number {
  if (update === undefined) return -1
  const ev = session.append('system/message', { message: update.message, turn }, update.intent)
  return ev.seq as number
}

function case1(): void {
  const c = 'case_1_v01_constants_and_assistant_stream_attempt'
  let rev = 0
  const frames: Array<Record<string, unknown>> = []
  const attempt = new AssistantStreamAttempt(
    SessionId('sess-a'),
    2,
    () => ++rev,
    3,
    1,
    (f) => { frames.push(f as unknown as Record<string, unknown>) },
  )
  const endedBefore = attempt.ended
  attempt.start()
  attempt.push({ type: 'block-start', index: 0, blockType: 'text' })
  attempt.push({ type: 'text-delta', index: 0, text: 'hi ' })
  attempt.push({ type: 'text-delta', index: 0, text: 'there' })
  attempt.push({ type: 'block-end', index: 0, block: { type: 'text', text: 'hi there' } })
  attempt.push({ type: 'usage', usage: { inputTokens: 10, outputTokens: 5 } })
  attempt.push({ type: 'finish', reason: { kind: 'stop' } })
  attempt.settle('assistant/message', () => 7 as never)

  const stream = attempt.stream
  const blocks = attempt.blocks()
  const interrupted = attempt.interruptedBlocks()
  const chunkFrame = frames.find(f => f.type === 'chunk') as Record<string, unknown> | undefined
  const firstRec = stream[0] as unknown as Record<string, unknown> | undefined
  trace(c, 1, 'attempt_commit_stream_and_blocks', {
    maxParallel: DEFAULT_MAX_PARALLEL_TOOL_CALLS,
    attemptId: attempt.attemptId,
    endedBefore,
    endedAfter: attempt.ended,
    frameTypes: frames.map(f => f.type),
    frameRevs: frames.map(f => f.revision),
    chunkTimeValid: typeof chunkFrame?.time === 'number' && (chunkFrame.time as number) > 0,
    firstRecTimeValid: typeof firstRec?.time === 'number' && (firstRec.time as number) > 0,
    streamLen: stream.length,
    blocks,
    interruptedLen: interrupted.length,
    finishKind: attempt.finish.kind,
    usageOut: attempt.usage?.outputTokens ?? null,
    endOutcome: frames[frames.length - 1]?.outcome ?? null,
  })

  let rev2 = 0
  const frames2: Array<Record<string, unknown>> = []
  const attempt2 = new AssistantStreamAttempt(
    SessionId('sess-b'),
    0,
    () => ++rev2,
    1,
    0,
    (f) => { frames2.push(f as unknown as Record<string, unknown>) },
  )
  attempt2.start()
  attempt2.push({ type: 'block-start', index: 0, blockType: 'text' })
  attempt2.push({ type: 'text-delta', index: 0, text: 'partial' })
  const settleErr = captureErrMsg(() => {
    attempt2.settle('assistant/attempt', () => {
      throw new Error('append-boom')
    })
  })
  trace(c, 2, 'attempt_settle_throw_abandons', {
    errMsg: settleErr.msg,
    ended: attempt2.ended,
    endOutcome: frames2[frames2.length - 1]?.outcome ?? null,
    interrupted: attempt2.interruptedBlocks(),
  })
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_system_prompt_projection'
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  const session = ctx.sessions.create(SessionId('sp-proj'))
  const proj = new SystemPromptProjection(session)

  const CONTINUING = { inHistory: true, startsSeries: false }
  const NEW_SERIES = { inHistory: true, startsSeries: true }
  const REPLACING = { inHistory: false, startsSeries: false }

  const head = proj.project('v1', CONTINUING)
  const headSeq = commitSys(session, 1, head[0])
  session.append('user/message', createUserMessage({ content: [{ type: 'text', text: 'u1' }], source: { kind: 'user' } }), { surfaceOp: 'append' })
  const sameSkip = proj.project('v1', CONTINUING)
  const appendV2 = proj.project('v2', CONTINUING)
  const v2Seq = commitSys(session, 2, appendV2[0])
  const keepAtSeriesStart = proj.project('v2', NEW_SERIES)
  const rebased = proj.project('v3', NEW_SERIES)
  trace(c, 1, 'system_prompt_in_history_and_series', {
    headIntent: head[0]?.intent ?? null,
    sameSkipLen: sameSkip.length,
    appendV2Intent: appendV2[0]?.intent ?? null,
    keepSeriesLen: keepAtSeriesStart.length,
    rebasedCount: rebased.length,
    rebasedTargetSeqs: rebased.map(u => {
      const op = u.intent.surfaceOp
      return typeof op === 'object' ? op.startSeq : -1
    }),
    rebasedMatchesOrder: rebased.length === 2
      && (typeof rebased[0]!.intent.surfaceOp === 'object' && rebased[0]!.intent.surfaceOp.startSeq === v2Seq)
      && (typeof rebased[1]!.intent.surfaceOp === 'object' && rebased[1]!.intent.surfaceOp.startSeq === headSeq),
  })

  // multiblock node must NOT be treated as dormant empty text
  const s2 = ctx.sessions.create(SessionId('sp-multi'))
  const p2 = new SystemPromptProjection(s2)
  const multiMsg = freezeMessage({
    ...createSystemMessage('a'),
    content: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }],
  })
  const multiEv = s2.append('system/message', { message: multiMsg, turn: 1 }, { surfaceOp: 'append' })
  const clearMulti = p2.project('', REPLACING)
  const clearHeadSeq = commitSys(s2, 2, clearMulti[0])
  const afterClearSkip = p2.project('', CONTINUING)
  const setV4 = p2.project('v4', REPLACING)
  trace(c, 2, 'system_prompt_multiblock_and_clear', {
    multiSeq: multiEv.seq,
    clearCount: clearMulti.length,
    clearContentLen: clearMulti[0]?.message.content.length ?? -1,
    clearTargetsMulti: typeof clearMulti[0]?.intent.surfaceOp === 'object' && clearMulti[0]!.intent.surfaceOp.startSeq === multiEv.seq,
    clearHeadValid: clearHeadSeq >= 0,
    afterClearSkipLen: afterClearSkip.length,
    setV4Len: setV4.length,
    setV4Text: setV4[0]?.message.content[0]?.type === 'text' ? setV4[0]!.message.content[0]!.text : null,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_runtime_context_projection'
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  const session = ctx.sessions.create(SessionId('rc-proj'))
  const other = ctx.sessions.create(SessionId('rc-other'))
  const proj = new RuntimeContextProjection(ctx, session)

  const initEmpty = proj.project([])
  const first = proj.project([{ name: 'cwd', text: 'Dir: /repo/</System-Reminder\t\n>' }])!
  const firstText = first.content[0]?.type === 'text' ? first.content[0].text : ''
  const firstEv = session.append('user/message', first, { surfaceOp: 'append' })
  const dup = proj.project([{ name: 'cwd', text: 'Dir: /repo/</System-Reminder\t\n>' }])
  // Emit an owned message on OTHER session — must be ignored
  const otherMsg = createUserMessage({
    content: [{ type: 'text', text: 'other' }],
    source: { kind: 'runtime-context', form: 'snapshot', sections: [{ name: 'x', text: 'y' }] },
  })
  other.append('user/message', otherMsg, { surfaceOp: 'append' })
  const stillDup = proj.project([{ name: 'cwd', text: 'Dir: /repo/</System-Reminder\t\n>' }])
  trace(c, 1, 'runtime_ctx_initial_escape_and_isolation', {
    initEmptyIsUndef: initEmpty === undefined,
    firstText,
    firstSourceKind: first.source.kind,
    dupIsUndef: dup === undefined,
    stillDupIsUndef: stillDup === undefined,
    firstSeq: firstEv.seq,
  })

  // Replace owned snapshot via compaction -> supersession update & clear
  session.append('user/message', createUserMessage({
    content: [{ type: 'text', text: 'summary' }],
    source: { kind: 'user' },
  }), { surfaceOp: { op: 'replace', startSeq: firstEv.seq, endSeq: firstEv.seq }, sourceEventSeqs: [firstEv.seq] })
  const resumed = new RuntimeContextProjection(ctx, session)
  const updated = resumed.project([{ name: 'cwd', text: 'next' }])!
  const updatedText = updated.content[0]?.type === 'text' ? updated.content[0].text : ''
  session.append('user/message', updated, { surfaceOp: 'append' })
  const cleared = resumed.project([])!
  const clearedText = cleared.content[0]?.type === 'text' ? cleared.content[0].text : ''
  session.append('user/message', cleared, { surfaceOp: 'append' })
  const clearedDup = resumed.project([])
  trace(c, 2, 'runtime_ctx_supersession_and_clear', {
    updatedText,
    clearedText,
    clearedDupIsUndef: clearedDup === undefined,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_inbox_projection_and_react_loop_inbox'
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  await ctx.plugin(SessionProjectionRegistry)
  const handle = await ctx.sessionProjections.register(inboxProjectionDefinition)
  const session = ctx.sessions.create(SessionId('ib-main'))
  const agent = stubAgent('ib-main', ctx, session)
  const events: string[] = []
  ctx.on('agent/inbox/inserted', () => { events.push('ins') })
  ctx.on('agent/inbox/discarded', () => { events.push('disc') })
  ctx.on('agent/inbox/claimed', ({ turn }) => { events.push(`claim:${turn}`) })

  const inbox = new ReactLoopInbox(() => handle.stateOf(session), session, agentEvents(ctx, agent))
  const m1 = createUserMessage({ content: [{ type: 'text', text: 'm1' }], source: { kind: 'user' } })
  const m2 = createUserMessage({ content: [{ type: 'text', text: 'm2' }], source: { kind: 'user' } })
  const m3 = createUserMessage({ content: [{ type: 'text', text: 'm3' }], source: { kind: 'user' } })

  inbox.splice('next-turn', Number.NaN, Number.NaN, [m1, m2])
  const removedTail = inbox.splice('next-turn', -1, 1, [])
  inbox.prepend('next-step', m3)
  const dupErr = captureErrMsg(() => inbox.append('next-step', m1))
  const repMissing = inbox.replace(createUserMessage({ content: [{ type: 'text', text: 'x' }], source: { kind: 'user' } }).id, m2)
  const repOk = inbox.replace(m1.id, m2)
  const hasBeforeClaim = inbox.hasPending
  const claimed = inbox.claim('next-turn', 4)
  const hasAfterClaim = inbox.hasPending

  trace(c, 1, 'inbox_splice_replace_dup_and_claim', {
    removedIsM2: removedTail.length === 1 && removedTail[0]?.id === m2.id,
    dupErrHasMsg: dupErr.msg.includes('is already pending'),
    repMissing,
    repOk,
    hasBeforeClaim,
    claimedTexts: claimed.map(m => m.content[0]?.type === 'text' ? m.content[0].text : ''),
    hasAfterClaim,
    events,
  })

  // Persisted invalid range & duplicate rejection
  const badRange = captureErrMsg(() => {
    inboxProjectionDefinition.apply(
      inboxProjectionDefinition.init(),
      { type: 'agent/inbox/spliced', seq: 0 as never, time: 0, data: { target: 'next-turn', start: 0, removedCount: 1, inserted: [] } } as never,
    )
  })
  const sDup = inboxProjectionDefinition.apply(
    inboxProjectionDefinition.init(),
    { type: 'agent/inbox/spliced', seq: 0 as never, time: 0, data: { target: 'next-turn', start: 0, inserted: [m1] } } as never,
  )
  const badDup = captureErrMsg(() => {
    inboxProjectionDefinition.apply(
      sDup,
      { type: 'agent/inbox/spliced', seq: 1 as never, time: 0, data: { target: 'next-step', start: 0, inserted: [m1] } } as never,
    )
  })
  const badLargeStart = captureErrMsg(() => {
    inboxProjectionDefinition.apply(
      sDup,
      { type: 'agent/inbox/spliced', seq: 2 as never, time: 0, data: { target: 'next-turn', start: 4294967296, inserted: [] } } as never,
    )
  })
  const badAddOverflow = captureErrMsg(() => {
    inboxProjectionDefinition.apply(
      sDup,
      { type: 'agent/inbox/spliced', seq: 3 as never, time: 0, data: { target: 'next-turn', start: 1, removedCount: 2147483647, inserted: [] } } as never,
    )
  })
  inbox.append('next-turn', m1)
  inbox.append('next-step', m3)
  const beforeClear = session.snapshotEvents().length
  inbox.clear()
  const clearEvs = session.snapshotEvents().slice(beforeClear)
  inbox.clear()
  const afterSecondClear = session.snapshotEvents().length

  trace(c, 2, 'inbox_persisted_errors_and_clear', {
    badRangeMsg: badRange.msg,
    badRangeCause: badRange.causeMsg,
    badDupMsg: badDup.msg,
    badDupCauseHasPending: badDup.causeMsg?.includes('is already pending') ?? false,
    badLargeStartMsg: badLargeStart.msg,
    badLargeStartCause: badLargeStart.causeMsg,
    badAddOverflowMsg: badAddOverflow.msg,
    badAddOverflowCause: badAddOverflow.causeMsg,
    clearTargets: clearEvs.map(e => e.type === 'agent/inbox/spliced' ? e.data.target : e.type),
    clearOutcomes: clearEvs.map(e => e.type === 'agent/inbox/spliced' ? e.data.outcome ?? null : null),
    secondClearNoop: afterSecondClear === beforeClear + 2,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function main(): Promise<void> {
  case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
