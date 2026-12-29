import { Context, Service } from '@deepseek-ai/cordis'
import { TypertRemoteService, remoteMethods } from '@deepseek-ai/dsh-typert-protocol'
import GoalService, {
  GOAL_CHANGE_VERSION,
  GoalError,
  applyGoalProjection,
  goalProjectionDefinition,
} from '@deepseek-ai/dsh-goal'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ ...fields, case: caseId, step, op }))
}

function cap(fn: () => unknown): Record<string, unknown> {
  try {
    fn()
    return { ok: true }
  } catch (err: unknown) {
    const e = err as { name?: string; code?: string; message?: string }
    return {
      ok: false,
      ...(e?.name !== undefined ? { name: e.name } : {}),
      ...(e?.code !== undefined ? { code: e.code } : {}),
      ...(e?.message !== undefined ? { message: e.message } : {}),
    }
  }
}

function makeHarness(config?: { defaultMaxGoalRounds?: number }) {
  const ctx = new Context()
  const ctxEmits: string[] = []
  const agentsMap = new Map<string, any>()
  let handle: any = undefined

  ctx.provide('agents', {
    get: (id: string) => agentsMap.get(id),
  } as any)
  ctx.provide('sessionProjections', {
    register: async (def: any) => {
      let state = def.init()
      handle = {
        stateOf: (_session: any) => state,
        __apply: (ev: any) => { state = def.apply(state, ev) },
        __def: def,
      }
      return handle
    },
  } as any)
  ctx.on('goal/activation-changed' as any, () => {
    ctxEmits.push('goal/activation-changed')
  })

  const sessionEvents: any[] = []
  const session: any = {
    id: 'sess-1',
    get seq() { return sessionEvents.length },
    append(type: string, data: any) {
      const ev = { type, seq: sessionEvents.length, time: 1000 + sessionEvents.length, data }
      sessionEvents.push(ev)
      handle.__apply(ev)
      ctx.emit('session/event' as any, session, ev)
      return ev
    },
  }
  const agent: any = {
    id: 'agent-1',
    session,
    ctx,
  }
  agentsMap.set(agent.id, agent)

  const goals = new GoalService(ctx, config)
  const fire = (name: string, ...args: unknown[]) => {
    ;(ctx as any).emit(name, ...args)
  }
  return { ctx, goals, agent, session, ctxEmits, fire, getHandle: () => handle }
}

async function main() {
  // Case 1: projection & create/get/disarm
  const c1 = 'case_1_projection_and_create'
  const initSt = goalProjectionDefinition.init()
  const badEv = { type: 'goal/change', seq: 7, time: 10, data: { kind: 'goal/change', version: 2 } }
  const failedSt = applyGoalProjection(initSt, badEv as any)
  const latchedSt = applyGoalProjection(failedSt, badEv as any)
  const parseFail = cap(() => goalProjectionDefinition.stateSchema.parse({ current: null, seenGoalIds: ['a', 'a'], failure: null }))
  const parseExtra = cap(() => goalProjectionDefinition.stateSchema.parse({ current: null, seenGoalIds: [], failure: null, extra: 1 }))
  emit(c1, 1, 'projection_definition', {
    key: goalProjectionDefinition.key,
    stateVersion: goalProjectionDefinition.stateVersion,
    version: GOAL_CHANGE_VERSION,
    wireNull: goalProjectionDefinition.wire.view(initSt) === null,
    hasFailure: failedSt.failure !== null,
    latchedSame: latchedSt === failedSt,
    parseFailOk: parseFail.ok,
    parseExtraOk: parseExtra.ok,
  })

  const h1 = makeHarness({ defaultMaxGoalRounds: 5 })
  await (h1.goals as any)[Service.init]()
  const created = h1.goals.create(h1.agent, { objective: '  ship goal  ' })
  const readBack = h1.goals.get(h1.agent)
  const disarmed = h1.goals.disarm(h1.agent)
  const ghostErr = cap(() => h1.goals.get({ id: 'agent-1', session: h1.session } as any))
  const badObjErr = cap(() => h1.goals.create(h1.agent, { objective: '   ' }))
  const badCfgErr = cap(() => new GoalService(new Context(), { defaultMaxGoalRounds: 0 }))
  emit(c1, 2, 'create_get_disarm', {
    idPrefix: created.id.startsWith('goal-'),
    rev: created.revision,
    objective: created.objective,
    phase: created.phase,
    maxGoalRounds: created.maxGoalRounds,
    createdAct: created.activation,
    readAct: readBack?.activation,
    disarmedAct: disarmed?.activation,
    disarmedRev: disarmed?.revision,
    updatedGeCreated: created.updatedAt >= created.createdAt,
    ghostCode: ghostErr.code,
    badObjCode: badObjErr.code,
    badCfgCode: badCfgErr.code,
    isGoalErr: new GoalError('x', 'GOAL_NOT_FOUND') instanceof Error,
    ctxEmits: h1.ctxEmits,
  })
  console.log('CASE_PASS|' + c1)

  // Case 2: CAS mutations & guards
  const c2 = 'case_2_cas_mutations_and_guards'
  const h2 = makeHarness()
  await (h2.goals as any)[Service.init]()
  const g0 = h2.goals.create(h2.agent, { objective: 'initial' })
  const emptyEditErr = cap(() => h2.goals.edit(h2.agent, g0, {}))
  const staleErr = cap(() => h2.goals.edit(h2.agent, { id: g0.id, revision: 99 }, { objective: 'x' }))
  const g1 = h2.goals.edit(h2.agent, g0, { objective: 'edited', maxGoalRounds: 4 })
  const resumeActiveErr = cap(() => h2.goals.resume(h2.agent, g1))
  const g2 = h2.goals.pause(h2.agent, g1)
  const g3 = h2.goals.resume(h2.agent, g2)
  emit(c2, 1, 'edit_pause_resume', {
    defaultMax: g0.maxGoalRounds,
    emptyEditCode: emptyEditErr.code,
    staleCode: staleErr.code,
    g1Rev: g1.revision,
    g1Obj: g1.objective,
    g1Max: g1.maxGoalRounds,
    g1Act: g1.activation,
    resumeActiveCode: resumeActiveErr.code,
    g2Phase: g2.phase,
    g2Act: g2.activation,
    g3Phase: g3.phase,
    g3Act: g3.activation,
    g3Rev: g3.revision,
  })

  const badBlockErr = cap(() => h2.goals.block(h2.agent, g3, { code: 'BadCode', message: 'no' }))
  const g4 = h2.goals.block(h2.agent, g3, { code: 'needs-auth', message: '  sign in  ' })
  const replaceErrBefore = cap(() => h2.goals.create(h2.agent, { objective: 'dup' }))
  const g5 = h2.goals.complete(h2.agent, g4)
  const g6 = h2.goals.create(h2.agent, { objective: 'after complete', maxGoalRounds: 3 })
  const replaceErrActive = cap(() => h2.goals.create(h2.agent, { objective: 'blocked dup' }))
  emit(c2, 2, 'block_complete_replace', {
    badBlockCode: badBlockErr.code,
    g4Phase: g4.phase,
    g4Act: g4.activation,
    g4Reason: g4.blockedReason,
    g5Phase: g5.phase,
    g5Act: g5.activation,
    g5Rev: g5.revision,
    replaceBeforeCode: replaceErrBefore.code,
    g6Phase: g6.phase,
    g6Rev: g6.revision,
    replaceActiveCode: replaceErrActive.code,
  })
  console.log('CASE_PASS|' + c2)

  // Case 3: clear, remoteExportCreate, descriptors, and external/agent events
  const c3 = 'case_3_clear_remote_and_events'
  const h3 = makeHarness()
  await (h3.goals as any)[Service.init]()
  const r0 = h3.goals.remoteExportCreate(h3.agent, { objective: 'remote goal', maxGoalRounds: 3 })
  const tomb = h3.goals.clear(h3.agent, r0.ref)
  const afterClear = h3.goals.get(h3.agent)
  const clearAgainErr = cap(() => h3.goals.clear(h3.agent, r0.ref))
  const methods = remoteMethods(h3.goals).map((m: any) => ({
    method: m.method,
    ...(m.exportName !== undefined ? { exportName: m.exportName } : {}),
    kind: m.invocation?.kind,
  }))
  emit(c3, 1, 'clear_and_remote', {
    inheritsRemoteService: h3.goals instanceof TypertRemoteService,
    refRev: r0.ref.revision,
    refMatchesId: r0.ref.id.startsWith('goal-'),
    tombSameId: tomb.id === r0.ref.id,
    tombRev: tomb.revision,
    afterClearUndef: afterClear === undefined,
    clearAgainCode: clearAgainErr.code,
    methods,
  })

  const gNew = h3.goals.create(h3.agent, { objective: 'watch events', maxGoalRounds: 2 })
  h3.fire('agent/created', { agent: h3.agent })
  const afterAgentCreated = h3.goals.get(h3.agent)?.activation
  const gRearmed = h3.goals.resume(h3.agent, gNew)
  h3.session.append('goal/change', {
    kind: 'goal/change',
    version: 1,
    operation: 'edit',
    goal: { id: gRearmed.id, revision: gRearmed.revision + 1, objective: 'external', phase: 'active', maxGoalRounds: 2 },
    roundsStarted: 0,
    createdAt: gRearmed.createdAt,
    updatedAt: gRearmed.updatedAt,
  })
  const afterExternal = h3.goals.get(h3.agent)
  emit(c3, 2, 'activation_events', {
    inject: GoalService.inject,
    createdAct: gNew.activation,
    afterAgentCreated,
    rearmedAct: gRearmed.activation,
    afterExternalObj: afterExternal?.objective,
    afterExternalAct: afterExternal?.activation,
    afterExternalRev: afterExternal?.revision,
  })
  console.log('CASE_PASS|' + c3)
  console.log('ALL_SPEC_PASS|3')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
