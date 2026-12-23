import { Context } from '@deepseek-ai/cordis'
import { createToolResultMessage, createUserMessage, HarnessError, type ToolCallId, type ToolSchema } from '@deepseek-ai/dsh-llm'
import { Session, SessionId, SessionLogOffset, SessionSeq, SESSION_FORMAT_VERSION, TOOL_OUTCOME_UNKNOWN, type SessionEvent } from '@deepseek-ai/dsh-session'
import { SessionProjectionRegistry } from '@deepseek-ai/dsh-session-projection'
import UserQuestionService, {
  UserQuestionError,
  TIMED_WAIT_PARAMETER,
  type AskUserQuestionAnswer,
  type AskUserQuestionRequestEvent,
} from '@deepseek-ai/dsh-user-questions'
import {
  applyUserQuestionEvent,
  foldUserQuestions,
  isTimedAskUserQuestionSchema,
  questionsOf,
  userQuestionProjectionDefinition,
} from './rc/packages/interaction/user-questions/src/projection.ts'
import { TimedQuestionWait } from './rc/packages/interaction/user-questions/src/timed-wait.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function errCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string') {
    return (err as { code: string }).code
  }
  return 'NO_CODE'
}

async function catchCode(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn()
    return 'OK'
  } catch (err) {
    return errCode(err)
  }
}

function catchSyncCode(fn: () => unknown): string {
  try {
    fn()
    return 'OK'
  } catch (err) {
    return errCode(err)
  }
}

function makeStubAgent(id: string, origin?: 'subagent') {
  const sid = SessionId(id)
  const header = {
    version: SESSION_FORMAT_VERSION,
    id: sid,
    createdAt: 0,
    isSeeded: false,
    ...(origin ? { origin } : {}),
  }
  const session = Session.create(sid, [], header, SessionLogOffset(0), [])
  const nextTurn: ReturnType<typeof createUserMessage>[] = []
  const nextStep: ReturnType<typeof createUserMessage>[] = []
  const steered: ReturnType<typeof createUserMessage>[] = []
  const agent = {
    id: sid,
    session,
    inbox: { nextTurn, nextStep },
    steer(msg: ReturnType<typeof createUserMessage>) {
      steered.push(msg)
      nextStep.push(msg)
    },
  }
  return { agent, session, nextTurn, nextStep, steered }
}

async function case1(): Promise<void> {
  const id = 'case_1_v01_ask_validation_and_provider_waterfall'
  const ctx = new Context()
  await ctx.plugin(UserQuestionService)
  const svc = ctx.userQuestions

  const emptyCode = await catchCode(() => svc.ask({ questions: [] }))
  const ac = new AbortController()
  ac.abort()
  const abortedCode = await catchCode(() =>
    svc.ask({ questions: [{ id: 'q1', question: 'Go?' }], signal: ac.signal }),
  )
  const noProviderCode = await catchCode(() =>
    svc.ask({ questions: [{ id: 'q1', question: 'Go?' }] }),
  )
  emit(id, 1, 'validation_rejects', {
    empty_code: emptyCode,
    aborted_code: abortedCode,
    no_provider_code: noProviderCode,
  })

  let delegatedCalls = 0
  const d1 = ctx.on('user-questions/request', (_req, next) => {
    delegatedCalls += 1
    return next()
  })
  const d2 = ctx.on('user-questions/request', async (req) => ({
    answers: req.questions.map((q) => ({ id: q.id, selected: ['yes'] })),
  }))
  const res = await svc.ask({
    questions: [{ id: 'confirm', question: 'Proceed?', options: [{ label: 'yes' }] }],
  })
  d2()
  d1()
  const afterDisposeCode = await catchCode(() =>
    svc.ask({ questions: [{ id: 'confirm', question: 'Proceed?' }] }),
  )
  emit(id, 2, 'provider_waterfall', {
    delegated_calls: delegatedCalls,
    answers_len: res.answers.length,
    first_id: res.answers[0]?.id ?? '',
    first_selected: res.answers[0]?.selected[0] ?? '',
    after_dispose_code: afterDisposeCode,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_intents_errors_and_restoration'
  const ctx = new Context()
  await ctx.plugin(UserQuestionService)
  const svc = ctx.userQuestions
  let dispose = ctx.on('user-questions/request', async (req) => ({
    answers: req.questions.map((q) => ({ id: q.id, selected: [q.options?.[0]?.label ?? 'ok'] })),
  }))

  const prUnoffered = await catchCode(() =>
    svc.ask({
      questions: [{
        id: 'pr', question: 'Approve?', detail: '# Plan',
        options: [{ label: 'Approve' }],
        intent: { kind: 'plan-review', approve: 'Ship it' },
      }],
    }),
  )
  const prNoDetail = await catchCode(() =>
    svc.ask({
      questions: [{
        id: 'pr', question: 'Approve?',
        options: [{ label: 'Approve' }],
        intent: { kind: 'plan-review', approve: 'Approve' },
      }],
    }),
  )
  const apBase = {
    id: 'access',
    question: 'Allow?',
    detail: 'Scope',
    options: [{ label: 'Task' }, { label: 'Deny' }, { label: 'Always' }],
    intent: { kind: 'approval' as const, approve: 'Task', reject: 'Deny', always: 'Always' },
  }
  const apUnoffered = await catchCode(() =>
    svc.ask({ questions: [{ ...apBase, intent: { ...apBase.intent, approve: 'Unknown' } }] }),
  )
  const apNoDetail = await catchCode(() =>
    svc.ask({ questions: [{ id: apBase.id, question: apBase.question, options: apBase.options, intent: apBase.intent }] }),
  )
  const apMultiSelect = await catchCode(() =>
    svc.ask({ questions: [{ ...apBase, multiSelect: true }] }),
  )
  const apWait = await catchCode(() =>
    svc.ask({ questions: [apBase], wait: { callId: 'c1' as ToolCallId } }),
  )
  const apDuplicate = await catchCode(() =>
    svc.ask({ questions: [{ ...apBase, intent: { ...apBase.intent, always: 'Task' } }] }),
  )
  const apExtra = await catchCode(() =>
    svc.ask({ questions: [{ ...apBase, options: [...apBase.options, { label: 'Extra' }] }] }),
  )
  const apMultiple = await catchCode(() =>
    svc.ask({ questions: [apBase, { ...apBase, id: 'other' }] }),
  )
  const prOk = await svc.ask({
    questions: [{
      id: 'pr', question: 'Approve?', detail: '# Plan',
      options: [{ label: 'Approve' }, { label: 'Decline' }],
      intent: { kind: 'plan-review', approve: 'Approve' },
    }],
  })
  const apOk = await svc.ask({ questions: [apBase] })
  emit(id, 1, 'intent_validation', {
    pr_unoffered: prUnoffered,
    pr_no_detail: prNoDetail,
    ap_unoffered: apUnoffered,
    ap_no_detail: apNoDetail,
    ap_multiselect: apMultiSelect,
    ap_wait: apWait,
    ap_duplicate: apDuplicate,
    ap_extra: apExtra,
    ap_multiple: apMultiple,
    pr_ok_selected: prOk.answers[0]?.selected[0] ?? '',
    ap_ok_selected: apOk.answers[0]?.selected[0] ?? '',
  })

  dispose()
  const transported = Object.assign(new Error('cancelled by client'), {
    name: 'UserQuestionError',
    code: 'ASK_CANCELLED',
  })
  dispose = ctx.on('user-questions/request', () => Promise.reject(transported))
  let restored: unknown = null
  try {
    await svc.ask({ questions: [{ id: 'q', question: 'Q?' }] })
  } catch (err) {
    restored = err
  }
  dispose()

  const ac = new AbortController()
  dispose = ctx.on('user-questions/request', () => {
    ac.abort(new Error('aborted mid-flight'))
    return Promise.reject(new Error('boom'))
  })
  const inflightAbortCode = await catchCode(() =>
    svc.ask({ questions: [{ id: 'q', question: 'Q?' }], signal: ac.signal }),
  )
  dispose()

  const ac2 = new AbortController()
  const domainErr = new UserQuestionError('user cancelled', 'ASK_CANCELLED')
  dispose = ctx.on('user-questions/request', () => {
    ac2.abort()
    return Promise.reject(domainErr)
  })
  let domainPreserved = false
  try {
    await svc.ask({ questions: [{ id: 'q', question: 'Q?' }], signal: ac2.signal })
  } catch (err) {
    domainPreserved = err === domainErr
  }
  dispose()

  const ordinary = new HarnessError('offline', 'PROVIDER_OFFLINE')
  dispose = ctx.on('user-questions/request', () => Promise.reject(ordinary))
  let ordinaryPassthrough = false
  try {
    await svc.ask({ questions: [{ id: 'q', question: 'Q?' }] })
  } catch (err) {
    ordinaryPassthrough = err === ordinary
  }
  dispose()

  emit(id, 2, 'error_restoration', {
    restored_is_uqe: restored instanceof UserQuestionError,
    restored_code: errCode(restored),
    restored_has_cause: (restored as Error | null)?.cause === transported,
    inflight_abort_code: inflightAbortCode,
    domain_preserved: domainPreserved,
    ordinary_passthrough: ordinaryPassthrough,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_projection_fold_and_ptc'
  const callId = 'call_ask_1' as ToolCallId
  const argsText = JSON.stringify({
    questions: [{
      id: 'scope',
      question: 'Which scope?',
      header: 'Scope',
      options: [{ label: 'Tool only', description: 'Only tool.' }, { label: 'All' }],
      multi_select: true,
    }],
  })
  const timedSchema: ToolSchema = {
    name: 'ask_user_question',
    description: 'Ask',
    parameters: { type: 'object', properties: { questions: { type: 'array' }, [TIMED_WAIT_PARAMETER]: { type: 'integer' } } },
  }
  const legacySchema: ToolSchema = {
    name: 'ask_user_question',
    description: 'Ask',
    parameters: { type: 'object', properties: { questions: { type: 'array' } } },
  }
  const bashSchema: ToolSchema = { name: 'bash', description: 'Run', parameters: { type: 'object', properties: {} } }
  const ev = <K extends SessionEvent['type']>(seq: number, type: K, data: SessionEvent<K>['data']): SessionEvent =>
    ({ type, seq: SessionSeq(seq), time: seq, data }) as SessionEvent
  const hdr = (seq: number, tools: ToolSchema[]) =>
    ev(seq, 'request/header', { header: { config: { provider: 'p', model: 'm' }, tools }, reason: 'initial' })
  const asked = ev(1, 'tool/call', { turn: 1, step: 1, callId, name: 'ask_user_question', arguments: argsText })
  const resEv = (text: string, error?: { name: string; code: string }) =>
    ev(2, 'tool/result', {
      turn: 1, step: 1,
      message: createToolResultMessage({ callId, content: [{ type: 'text', text }], isError: error !== undefined }),
      ...(error ? { error } : {}),
    })
  const qNorm = questionsOf(argsText)
  const legacyView = foldUserQuestions([hdr(0, [legacySchema]), asked])
  const openView = foldUserQuestions([hdr(0, [timedSchema]), asked])
  const contView = foldUserQuestions([hdr(0, [timedSchema]), asked, resEv('{"pending":true,"callId":"call_ask_1"}')])
  const replyMsg = createUserMessage({
    source: { kind: 'user-question-reply', callId, outcome: 'answered' },
    content: [{ type: 'text', text: JSON.stringify({ answers: [{ id: 'scope', selected: ['Tool only'] }] }) }],
  })
  const settledView = foldUserQuestions([hdr(0, [timedSchema]), asked, resEv('{"pending":true,"callId":"call_ask_1"}'), ev(3, 'user/message', replyMsg)])
  const unknownView = foldUserQuestions([hdr(0, [timedSchema]), asked, resEv('interrupted', { name: 'SessionFormatError', code: TOOL_OUTCOME_UNKNOWN })])
  const errView = foldUserQuestions([hdr(0, [timedSchema]), asked, resEv('boom', { name: 'Error', code: 'UNEXPECTED' })])
  const subCallId = 'run_1:ptc:1' as ToolCallId
  const ptcView = foldUserQuestions([
    hdr(0, [{ name: 'run_code', description: 'Run', parameters: { type: 'object' } }]),
    ev(2, 'tool/ptc-dispatch', {
      rootCallId: 'run_1' as ToolCallId,
      parentCallId: 'run_1' as ToolCallId,
      subCallId,
      name: 'ask_user_question',
      arguments: JSON.parse(argsText),
      isError: false,
      content: [{ type: 'text', text: JSON.stringify({ pending: true, callId: subCallId }) }],
    } as SessionEvent<'tool/ptc-dispatch'>['data']),
  ])
  const fold1 = [hdr(0, [timedSchema]), asked].reduce(applyUserQuestionEvent, { timed: false, questions: { active: [], settled: [] } })
  const fold2 = applyUserQuestionEvent(fold1, ev(5, 'turn/start', { turn: 2 }))
  emit(id, 1, 'schema_and_fold', {
    is_timed_true: isTimedAskUserQuestionSchema(timedSchema),
    is_timed_legacy: isTimedAskUserQuestionSchema(legacySchema),
    is_timed_bash: isTimedAskUserQuestionSchema(bashSchema),
    is_timed_noprops: isTimedAskUserQuestionSchema({ name: 'ask_user_question', parameters: { type: 'object' } }),
    q_empty_null: questionsOf('{"questions":[]}') === null,
    q_bad_null: questionsOf('{"questions":[{"id":"x"}]}') === null,
    q_norm_multiselect: qNorm?.[0]?.multiSelect === true,
    legacy_active_len: legacyView.active.length,
    open_state: openView.active[0]?.state ?? '',
    cont_state: contView.active[0]?.state ?? '',
    settled_ans_len: settledView.settled[0]?.answers.length ?? 0,
    unknown_state: unknownView.active[0]?.state ?? '',
    err_active_len: errView.active.length,
    ptc_state: ptcView.active[0]?.state ?? '',
    unrelated_same_ref: fold2 === fold1,
    timed_param: TIMED_WAIT_PARAMETER,
  })

  const inherited = userQuestionProjectionDefinition.init({} as never, SessionLogOffset(2))
  const inhNext = userQuestionProjectionDefinition.apply(inherited, hdr(0, [timedSchema]))
  const fresh = userQuestionProjectionDefinition.init({} as never, SessionLogOffset(0))
  const armed = userQuestionProjectionDefinition.apply(fresh, hdr(0, [timedSchema]))
  const sampleRow = {
    callId: 'call_ask_1',
    questions: [{ id: 'scope', question: 'Q?', options: [{ label: 'A' }], multiSelect: true }],
    state: 'continued',
  }
  const restored = userQuestionProjectionDefinition.stateSchema.parse({
    inheritedEventCount: 3,
    timed: true,
    questions: { active: [sampleRow], settled: [] },
  })
  let dupErrHasUnique = false
  try {
    userQuestionProjectionDefinition.wire.viewSchema.parse({
      active: [sampleRow, { ...sampleRow, state: 'open' }],
      settled: [],
    })
  } catch (err) {
    dupErrHasUnique = String(err).includes('callIds must be unique')
  }
  let emptyCidRejected = false
  try {
    userQuestionProjectionDefinition.wire.viewSchema.parse({
      active: [{ ...sampleRow, callId: '' }],
      settled: [],
    })
  } catch {
    emptyCidRejected = true
  }
  emit(id, 2, 'projection_def_and_schemas', {
    key: userQuestionProjectionDefinition.key,
    state_version: userQuestionProjectionDefinition.stateVersion,
    inherited_same_ref: inhNext === inherited,
    empty_view_same_ref: userQuestionProjectionDefinition.wire.view(armed) === userQuestionProjectionDefinition.wire.view(fresh),
    restored_iec: Number(restored.inheritedEventCount),
    dup_err_has_unique: dupErrHasUnique,
    empty_cid_rejected: emptyCidRejected,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_timed_wait_and_answer_lifecycle'
  const wait = new TimedQuestionWait(Date.now() + 60_000, undefined, new Error('timeout'))
  const client = new AbortController()
  const iter = wait.attach(client.signal)[Symbol.asyncIterator]()
  const frame = await iter.next()
  const endP = iter.next()
  wait.close(new Error('closed'))
  await wait.done
  await endP
  const parent = new AbortController()
  const childWait = new TimedQuestionWait(Date.now() + 60_000, parent.signal, new Error('timeout'))
  parent.abort(new Error('turn ended'))
  await childWait.done
  const unrelatedParent = new AbortController()
  const uWait = new TimedQuestionWait(Date.now() + 60_000, unrelatedParent.signal, new Error('timeout'))
  uWait.close(new Error('closed'))
  await uWait.done

  const ctx = new Context()
  const agentsMap = new Map<string, unknown>()
  ctx.provide('agents', { get: (aid: string) => agentsMap.get(aid) })
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(UserQuestionService)
  const svc = ctx.userQuestions

  const root = makeStubAgent('root-1')
  const stale = makeStubAgent('root-1')
  const sub = makeStubAgent('sub-1', 'subagent')
  const ghost = makeStubAgent('ghost-1')
  agentsMap.set(root.agent.id, root.agent)
  agentsMap.set(sub.agent.id, sub.agent)

  const timedQs = [{ id: 'scope', question: 'Which scope?', options: [{ label: 'Tool only' }] }]
  const tcid = 'ask-timed-1' as ToolCallId
  const badTimeoutCodes = [
    await catchCode(() => svc.askTimed({ agent: root.agent as never, questions: timedQs }, tcid, 0)),
    await catchCode(() => svc.askTimed({ agent: root.agent as never, questions: timedQs }, tcid, -1)),
    await catchCode(() => svc.askTimed({ agent: root.agent as never, questions: timedQs }, tcid, 1.5)),
  ]
  const hold = Promise.withResolvers<AskUserQuestionAnswer>()
  let d = ctx.on('user-questions/request', () => hold.promise)
  const p1 = svc.askTimed({ agent: root.agent as never, questions: timedQs }, tcid, 60_000)
  const dupWaitCode = await catchCode(() =>
    svc.askTimed({ agent: root.agent as never, questions: timedQs }, tcid, 60_000),
  )
  hold.resolve({ answers: [{ id: 'scope', selected: ['Tool only'] }] })
  await p1
  d()

  let mode: 'timeout' | 'cancel' | 'answer' = 'timeout'
  let seenTimed = false
  d = ctx.on('user-questions/request', (req: AskUserQuestionRequestEvent) => {
    seenTimed = req.wait?.timed === true && req.wait?.callId === tcid
    if (mode === 'timeout') {
      const e = new Error('client timed out') as Error & { code: string }
      e.name = 'UserQuestionError'
      e.code = 'ASK_TIMED_OUT'
      return Promise.reject(e)
    }
    if (mode === 'cancel') {
      const e = new Error('client cancelled') as Error & { code: string }
      e.name = 'UserQuestionError'
      e.code = 'ASK_CANCELLED'
      return Promise.reject(e)
    }
    return Promise.resolve({ answers: [{ id: 'scope', selected: ['Tool only'] }] })
  })
  const timeoutRes = await svc.askTimed({ agent: root.agent as never, questions: timedQs }, tcid, 60_000)
  mode = 'cancel'
  const clientCancelCode = await catchCode(() =>
    svc.askTimed({ agent: root.agent as never, questions: timedQs }, tcid, 60_000),
  )
  mode = 'answer'
  const answeredRes = await svc.askTimed({ agent: root.agent as never, questions: timedQs }, tcid, 60_000)
  d()

  emit(id, 1, 'timed_wait_and_ask_timed', {
    claim_done: frame.done === true,
    claim_has_rem: !frame.done && typeof frame.value?.remainingMs === 'number' && frame.value.remainingMs > 0,
    after_close_aborted: wait.signal.aborted,
    parent_abort_child: childWait.signal.aborted,
    parent_stays_open: !unrelatedParent.signal.aborted,
    bad_timeout_codes: badTimeoutCodes,
    dup_wait_code: dupWaitCode,
    client_timeout_pending: 'pending' in timeoutRes && timeoutRes.pending === true,
    client_cancel_code: clientCancelCode,
    answered_ok: 'answers' in answeredRes && answeredRes.answers.length === 1,
    answered_wait_timed: seenTimed,
  })

  const batch = { answers: [{ id: 'scope', selected: ['Tool only'] }] }
  const unattestedCode = catchSyncCode(() => svc.answer(ghost.agent as never, tcid, batch))
  const staleCode = catchSyncCode(() => svc.answer(stale.agent as never, tcid, batch))
  const delegatedCode = catchSyncCode(() => svc.answer(sub.agent as never, tcid, batch))

  root.session.append('turn/start', { turn: 1 })
  root.session.append('step/start', { turn: 1, step: 1 })
  root.session.append('request/header', {
    header: {
      config: { provider: 'p', model: 'm' },
      tools: [{
        name: 'ask_user_question',
        description: 'Ask',
        parameters: { type: 'object', properties: { questions: { type: 'array' }, [TIMED_WAIT_PARAMETER]: { type: 'integer' } } },
      }],
    },
    reason: 'initial',
  })
  root.session.append('tool/call', {
    turn: 1, step: 1, callId: tcid, name: 'ask_user_question',
    arguments: JSON.stringify({ questions: timedQs }),
  })
  root.session.append('tool/result', {
    turn: 1, step: 1,
    message: createToolResultMessage({
      callId: tcid,
      content: [{ type: 'text', text: JSON.stringify({ pending: true, callId: tcid }) }],
      isError: false,
    }),
  }, { surfaceOp: 'append' })

  const badAnswerCodes = [
    catchSyncCode(() => svc.answer(root.agent as never, tcid, { answers: [] })),
    catchSyncCode(() => svc.answer(root.agent as never, tcid, { answers: [{ id: 'other', selected: ['x'] }] })),
    catchSyncCode(() => svc.answer(root.agent as never, tcid, { answers: [{ id: 'scope', selected: ['a'] }, { id: 'scope', selected: ['b'] }] })),
  ]
  const firstAnswerOk = svc.answer(root.agent as never, tcid, batch)
  const replyQueuedCode = catchSyncCode(() => svc.answer(root.agent as never, tcid, batch))
  const firstMsg = root.steered[0]!
  root.nextStep.shift()
  ctx.emit('agent/inbox/discarded', { agent: root.agent, message: firstMsg })
  const retryAfterDiscardOk = svc.answer(root.agent as never, tcid, batch)
  const secondMsg = root.steered[1]!
  root.nextStep.shift()
  ctx.emit('agent/inbox/claimed', { agent: root.agent, message: secondMsg, turn: 1 })
  const turnEndEv = root.session.append('turn/end', { turn: 1, reason: { kind: 'completed' } })
  ctx.emit('session/event', root.session, turnEndEv)
  const retryAfterTurnEndOk = svc.answer(root.agent as never, tcid, batch)
  const thirdMsg = root.steered[2]!
  root.session.append('user/message', thirdMsg, { surfaceOp: 'append' })
  const afterAdmitAnswerOk = svc.answer(root.agent as never, tcid, batch)

  emit(id, 2, 'late_answer_lifecycle', {
    unattested_code: unattestedCode,
    stale_code: staleCode,
    delegated_code: delegatedCode,
    bad_answer_codes: badAnswerCodes,
    first_answer_ok: firstAnswerOk,
    steer_count: root.steered.length,
    reply_queued_code: replyQueuedCode,
    retry_after_discard_ok: retryAfterDiscardOk,
    retry_after_turn_end_ok: retryAfterTurnEndOk,
    after_admit_answer_ok: afterAdmitAnswerOk,
  })
  await ctx.fiber.dispose()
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
