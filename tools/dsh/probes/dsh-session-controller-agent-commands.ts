import { Context } from './rc/vendor/cordis/src/index.ts'
import { AttachmentError } from './rc/packages/attachment/attachment/src/index.ts'
import { SessionQueryError } from './rc/packages/session-query/session-query/src/config.ts'
import { SessionTitleInvalidError } from './rc/packages/session/session-title/src/index.ts'
import {
  ApiSessionAgentController,
  ApiSessionCwdConflict,
  ApiSessionNotFound,
  ApiSessionPresetConflict,
  ApiSessionSubagentOwnership,
  apiSessionSubagentOwnershipError,
  hasApiSessionSubagentOwner,
} from './rc/packages/api/session-controller/src/agent.ts'
import {
  SessionCommandController,
  hasPromptContent,
} from './rc/packages/api/session-controller/src/commands.ts'

function emit(caseId: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...payload })}`)
}

function bindCtxProps(ctx: any, props: Record<string, unknown>): any {
  for (const [k, v] of Object.entries(props)) {
    ctx[k] = v
  }
  return ctx
}

async function case1(): Promise<void> {
  const id = 'case_1_agent_errors_resolve_and_dedup'
  const nf = new ApiSessionNotFound('gone')
  const so = new ApiSessionSubagentOwnership('child-1' as any)
  const cc1 = new ApiSessionCwdConflict('s1' as any, '/new', undefined)
  const cc2 = new ApiSessionCwdConflict('s1' as any, '/new', '/old')
  const pc = new ApiSessionPresetConflict('s1' as any, 'pro')
  const subErr = apiSessionSubagentOwnershipError('child-1' as any)
  emit(id, 1, 'agent_errors_and_subagent_owner', {
    nfInst: nf instanceof ApiSessionNotFound,
    soSid: so.sessionId,
    cc1HasNoCwd: cc1.message.includes('records no cwd'),
    cc2Msg: cc2.message,
    pcPreset: pc.requestedPreset,
    subErrCode: subErr.code,
    ownerTrue: hasApiSessionSubagentOwner({ header: { origin: 'subagent' } } as any),
    ownerFalse: hasApiSessionSubagentOwner({ header: {} } as any),
  })

  let observeCalls = 0
  let resumeCalls = 0
  let disposedObs = 0
  const agentObj = { id: 's-cold', session: { id: 's-cold', header: { id: 's-cold', cwd: '/w' } }, ctx: { tag: 'actx' } }
  const ctx = bindCtxProps(new Context(), {
    agents: {
      get: () => undefined,
      async resume() {
        resumeCalls += 1
        return { agent: agentObj }
      },
    },
    sessions: { get: () => undefined },
    sessionQuery: {
      async observeSession(sid: string) {
        observeCalls += 1
        if (sid === 'missing') throw new SessionQueryError('missing', 'SESSION_QUERY_SESSION_NOT_FOUND')
        return {
          header: { id: sid, cwd: '/w' },
          projections: { values: { agentPreset: 'std' } },
          [Symbol.dispose]() { disposedObs += 1 },
        }
      },
    },
    agentDefaultModel: { currentSelection: () => ({ provider: 'p1', model: 'm1' }) },
    get: () => undefined,
  })
  const ctrl = new ApiSessionAgentController(ctx)
  const [r1, r2, rMiss] = await Promise.all([
    ctrl.resolveAgent('s-cold' as any),
    ctrl.resolveAgent('s-cold' as any),
    ctrl.resolveAgent('missing' as any),
  ])
  emit(id, 2, 'agent_resolve_dedup_and_missing', {
    r1Id: 'agent' in r1 ? r1.agent.id : null,
    sameAgent: 'agent' in r1 && 'agent' in r2 && r1.agent === r2.agent,
    observeCalls,
    resumeCalls,
    disposedObs,
    missCode: 'error' in rMiss ? rMiss.error.code : null,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_agent_create_reuse_and_conflicts'
  const liveSess = { id: 's-live', header: { id: 's-live', cwd: '/w' } }
  const liveAgent = { id: 's-live', session: liveSess }
  const selectedPresets: string[] = []
  const ctx = bindCtxProps(new Context(), {
    agents: {
      get: (sid: string) => (sid === 's-live' ? liveAgent : undefined),
      turnBoundaryOf: () => ({ openTurnStartSeq: null, lastTurn: 0 }),
      async create(args: any) {
        return { agent: { id: args.sessionId, session: { id: args.sessionId, header: { cwd: args.meta.cwd } } } }
      },
    },
    sessions: { get: () => undefined },
    sessionQuery: {
      async observeSession() {
        return {
          header: { id: 's-used', cwd: '/w' },
          events: [{ type: 'turn/start', seq: 0 }],
          [Symbol.dispose]() {},
        }
      },
    },
    agentDefaultModel: { currentSelection: () => ({ provider: 'p1', model: 'm1' }) },
    get(name: string) {
      if (name === 'agentPresets') return {
        async resolve(pid?: string) { return { id: pid ?? 'default-preset' } },
        async mount() {},
        presetForSession: () => 'old-preset',
        async select(_ag: any, target: string) { selectedPresets.push(target) },
      }
      return undefined
    },
  })
  const ctrl = new ApiSessionAgentController(ctx)
  const reused = await ctrl.createSession({
    sessionId: 's-live' as any,
    cwd: '/w',
    agentPreset: 'new-preset',
    reusable: () => true,
  })
  let cwdErrName = ''
  try {
    await ctrl.createSession({ sessionId: 's-live' as any, cwd: '/other', reusable: () => true })
  } catch (e: any) { cwdErrName = e.name }
  const nonReuse = await ctrl.createSession({
    sessionId: 's-used' as any,
    cwd: '/w',
    reusable: () => true,
  })
  emit(id, 1, 'agent_create_reuse_and_conflict', {
    reusedId: reused.agent.id,
    selectedPresets,
    cwdErrName,
    nonReuseDiffers: nonReuse.agent.id !== 's-used',
    nonReuseHasPrefix: nonReuse.agent.id.startsWith('session-'),
  })

  const order: string[] = []
  const fakeAg = { id: 'a' } as any
  await Promise.all([
    ctrl.serializeImageAdmission(fakeAg, async () => {
      order.push('1-start')
      await Promise.resolve()
      order.push('1-end')
    }),
    ctrl.serializeImageAdmission(fakeAg, async () => {
      order.push('2-start')
      order.push('2-end')
    }),
  ])
  let presetErr = false
  try { ctrl.presetForObservation({ header: { id: 'x' } } as any) } catch { presetErr = true }
  emit(id, 2, 'agent_serialize_and_preset_obs', {
    order,
    presetErr,
    presetVal: ctrl.presetForObservation({ projections: { values: { agentPreset: 'std' } } } as any),
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_commands_create_model_rename_and_fork'
  const ws = { id: 'ws-1', path: '/ws1', sessionIds: ['s-1'], async attachSession() {} }
  let registeredKey = ''
  let lastForkInherited = -1
  let disposedFork = false
  const ctx = bindCtxProps(new Context(), {
    sessionProjections: {
      async register(def: any) {
        registeredKey = def.key
        return { stateOf: () => ({ ending: null }) }
      },
    },
    workspaceRegistry: {
      archivedSessionIds: [],
      get: (wid: string) => (wid === 'ws-1' ? ws : undefined),
      list: () => [ws],
    },
    agents: {
      get: () => undefined,
      async create(args: any) {
        if (args.inheritedEventCount !== undefined) lastForkInherited = args.inheritedEventCount
        return { agent: { id: args.sessionId } }
      },
    },
    sessionQuery: {
      async observeSession(sid: string) {
        if (sid === 'no-turn') return { header: { id: sid, cwd: '/ws1' }, events: [], projections: { values: {} }, [Symbol.dispose]() {} }
        return {
          header: { id: sid, cwd: '/ws1' },
          events: [
            { type: 'turn/start', seq: 0, time: 1, data: {} },
            { type: 'turn/end', seq: 1, time: 2, data: { reason: { kind: 'completed' } } },
          ],
          projections: { values: { agentPreset: 'p' } },
          [Symbol.dispose]() { disposedFork = true },
        }
      },
    },
    agentDefaultModel: {
      currentSelection: () => ({ provider: 'p1', model: 'm1' }),
      async saveSelection() {},
    },
    llm: {
      async listProviders() { return [{ id: 'p1' }] },
      async listModels() { return [{ id: 'm1', name: 'M1' }] },
      async resolveCallConfig() {},
    },
    logger: { warn() {} },
    get(name: string) {
      if (name === 'sessionTitle') return {
        rename(_s: any, title: string) {
          if (title === '') throw new SessionTitleInvalidError('empty title')
          return { title, eventSeq: 5 }
        },
      }
      return undefined
    },
  })
  const fakeAgent = { id: 's-1', session: { id: 's-1', header: { id: 's-1', cwd: '/ws1' } }, model: { select() {} } }
  const fakeAgentsCtrl: any = {
    async createSession() { return { agent: fakeAgent, agentPreset: 'std' } },
    async resolveAgent() { return { agent: fakeAgent } },
    async serializeImageAdmission(_ag: any, op: () => Promise<any>) { return op() },
    presetForObservation: () => undefined,
    async composeAgent() { return { setup() {} } },
  }
  const cmd = new SessionCommandController(ctx, fakeAgentsCtrl, '/def')
  await cmd.initialize()
  let badCreate = ''
  try { await cmd.create({ workspaceId: 'ws-1' as any, cwd: '/x' }) } catch (e: any) { badCreate = e.code }
  const created = await cmd.create({ workspaceId: 'ws-1' as any })
  const renOk = await cmd.rename({ sessionId: 's-1' as any, title: 'Hi' })
  let renBad = ''
  try { await cmd.rename({ sessionId: 's-1' as any, title: '' }) } catch (e: any) { renBad = e.code }
  emit(id, 1, 'commands_init_create_and_rename', {
    registeredKey,
    badCreate,
    createdSid: created.sessionId,
    createdPreset: created.agentPreset,
    renTitle: renOk.title,
    renSeq: renOk.seq,
    renBad,
  })

  const forked = await cmd.fork({ sessionId: 's-1' as any })
  let badAtSeq = ''
  try { await cmd.fork({ sessionId: 's-1' as any, atSeq: -1 }) } catch (e: any) { badAtSeq = e.code }
  let noTurnCode = ''
  try { await cmd.fork({ sessionId: 'no-turn' as any }) } catch (e: any) { noTurnCode = e.code }
  emit(id, 2, 'commands_fork', {
    forkHasPrefix: forked.sessionId.startsWith('session-'),
    lastForkInherited,
    disposedFork,
    badAtSeq,
    noTurnCode,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_commands_prompt_queue_attach_and_cancel'
  let cancelled = false
  let steered = false
  let retiredRpc = ''
  const inboxNextTurn: any[] = [
    { id: 'q1', role: 'user', content: [{ type: 'text', text: 'hi' }], source: { kind: 'user', rpcId: 'rpc-q1' } },
  ]
  const liveAgent: any = {
    id: 's-1',
    status: 'running',
    session: {
      id: 's-1',
      header: { id: 's-1', cwd: '/w' },
      seq: 0,
      inheritedEventCount: 0,
      snapshotEvents: () => [],
    },
    inbox: {
      nextTurn: inboxNextTurn,
      nextStep: [],
      replace() {},
      remove(itemId: string) {
        const idx = inboxNextTurn.findIndex((m) => m.id === itemId)
        if (idx >= 0) inboxNextTurn.splice(idx, 1)
      },
    },
    model: { current: () => ({ provider: 'p1', model: 'm1' }) },
    followup() {},
    steer() { steered = true },
    cancel() { cancelled = true },
    async runMaintenance(fn: () => Promise<any>) { return fn() },
  }
  const ctx = bindCtxProps(new Context(), {
    agents: { get: (sid: string) => (sid === 's-1' ? liveAgent : undefined) },
    attachments: {
      async admitPromptContent(parts: any[]) { return parts },
      async readImage(ref: string) {
        if (ref === 'bad') throw new AttachmentError('bad image', 'IMAGE_NOT_FOUND')
        return { ref, data: new Uint8Array([1, 2, 3]) }
      },
    },
    fileUploads: {
      resolve: () => undefined,
      bindPrompt: () => ({ commit() {}, [Symbol.dispose]() {} }),
      retirePrompt: (_a: any, rpcId: string) => { retiredRpc = rpcId },
    },
    llm: { async resolveModelInfo() { return { inputModalities: ['text'] } } },
  })
  const fakeAgentsCtrl: any = {
    async resolveAgent() { return { agent: liveAgent } },
    async serializeImageAdmission(_ag: any, op: () => Promise<any>) { return op() },
  }
  const cmd = new SessionCommandController(ctx, fakeAgentsCtrl, '/def')
  const attOk = await cmd.attachment({ attachment: 'ok' as any })
  let attBad = ''
  try { await cmd.attachment({ attachment: 'bad' as any }) } catch (e: any) { attBad = e.code }
  let nonTextEdit = ''
  try {
    await cmd.updateQueue({ sessionId: 's-1' as any, itemId: 'q1' as any, action: { kind: 'edit', content: [{ type: 'image' } as any] } })
  } catch (e: any) { nonTextEdit = e.details.reason }
  const rem = await cmd.updateQueue({ sessionId: 's-1' as any, itemId: 'q1' as any, action: { kind: 'remove' } })
  emit(id, 1, 'commands_prompt_content_att_and_queue', {
    hpcWs: hasPromptContent([{ type: 'text', text: '   ' }]),
    hpcText: hasPromptContent([{ type: 'text', text: 'hi' }]),
    attB64: attOk.data,
    attBad,
    nonTextEdit,
    remAccepted: rem.accepted,
    retiredRpc,
  })

  const promptRes = await cmd.prompt(
    { sessionId: 's-1' as any, requestId: 'r1' as any, mode: 'steer', content: [{ type: 'text', text: 'go' }] },
    { kind: 'user', rpcId: 'r1' as any },
  )
  const cancelRes = cmd.cancel({ sessionId: 's-1' as any })
  let cancelMissing = ''
  try { cmd.cancel({ sessionId: 'nope' as any }) } catch (e: any) { cancelMissing = e.code }
  emit(id, 2, 'commands_prompt_and_cancel', {
    promptAccepted: promptRes.accepted,
    steered,
    cancelAccepted: cancelRes.accepted,
    cancelled,
    cancelMissing,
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
