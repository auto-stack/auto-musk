// Dual-side differential probe for `@deepseek-ai/dsh-api-session-controller` Batch 8 (PLAN-228, 40/40 closure).
import { Context } from './rc/vendor/cordis/src/index.ts'
import { RemoteError } from './rc/packages/typert/protocol/src/remote-error.ts'

const REMOTE_METHOD_DESCRIPTOR = '@deepseek-ai/dsh-typert-protocol/remote-methods'
import {
  ApiSessionNotFound,
  SessionController,
  SessionFileReferences,
  SessionSkillCatalog,
} from './rc/packages/api/session-controller/src/index.ts'

function emit(caseId: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...payload })}`)
}

function makeBaseCtx(overrides: Record<string, unknown> = {}): { ctx: any; registered: Record<string, any>; events: Array<unknown[]> } {
  const ctx = new Context() as any
  const registered: Record<string, any> = {}
  const events: Array<unknown[]> = []
  ctx.typert = {
    resources: {
      register: (kind: string, spec: any) => { registered[kind] = spec },
    },
    lookups: { configure: () => {} },
    contexts: { configureHost: () => {} },
    registerRemote: () => () => {},
  }
  ctx.typertGateway = {}
  ctx.agentDefaultModel = {
    currentSelection: () => ({ provider: 'x', model: 'y' }),
    saveSelection: async (sel: any) => { events.push(['saveSelection', sel]) },
  }
  ctx.agents = { list: () => [] }
  ctx.attachments = {}
  ctx.fileUploads = {
    registerAgentResolver: () => () => {},
  }
  ctx.fs = {
    processPathFromHostPath: (p: string) => (p.includes('bad') ? undefined : `mapped:${p}`),
    resolve: async (m: string) => ({ resolved: m }),
    processPath: (r: any) => (String(r.resolved).startsWith('mapped:') ? String(r.resolved).slice(7) : ''),
  }
  ctx.llm = {
    listProviders: () => [{ id: 'deepseek-account', name: 'DeepSeek' }],
    listConfigurableProviders: () => [],
    listModels: async (id: string) => (id === 'deepseek-account' ? [{ id: 'ds-chat', name: 'DS Chat' }] : []),
    resolveModelInfo: async () => ({ reasoning: { efforts: [{ id: 'high', name: 'High' }], defaultEffort: 'high' } }),
  }
  ctx.remoteAccess = {
    allows: (res: any) => res.id !== 's-deny',
  }
  ctx.sessions = {
    get: () => undefined,
    list: () => [],
  }
  ctx.sessionProjections = {
    register: async () => ({ read: () => undefined, readMany: async () => new Map() }),
    onEventChanged: () => () => {},
  }
  ctx.sessionQuery = {
    list: async () => [],
  }
  ctx.workspaceRegistry = {}
  ctx.emit = (name: string, ...args: unknown[]) => { events.push([name, ...args]) }
  const origGet = ctx.get.bind(ctx)
  ctx.get = (name: string) => (Object.prototype.hasOwnProperty.call(overrides, name) ? overrides[name] : origGet(name))
  Object.assign(ctx, overrides)
  return { ctx, registered, events }
}

async function case1(): Promise<void> {
  const id = 'case_1_metadata_inject_and_resource_resolver'
  const { ctx, registered } = makeBaseCtx()
  const sc = new SessionController(ctx, { nativeOpen: false }, {})
  await (sc as any)[Symbol.for('cordis.init')]()
  const desc = (SessionController.prototype as any)[REMOTE_METHOD_DESCRIPTOR]
  const methods = (desc?.methods ?? []).map((m: any) => `${m.method}:${m.mode ?? 'rpc'}`).sort()
  const resolveFn = registered['session']?.resolve
  const rDirect = resolveFn({ args: { sessionId: 's-1' }, parameters: [{ name: 'sessionId', wire: 'sessionId' }] })
  const rObjSid = resolveFn({ args: { req: { sessionId: 's-2' } }, parameters: [{ name: 'req', wire: 'req' }] })
  const rAddrSess = resolveFn({ args: { req: { address: { kind: 'session', sessionId: 's-3' } } }, parameters: [{ name: 'req', wire: 'req' }] })
  const rAddrSub = resolveFn({ args: { req: { address: { kind: 'subagent', childSessionId: 's-4' } } }, parameters: [{ name: 'req', wire: 'req' }] })
  let rBothErr = ''
  try {
    resolveFn({ args: { req: { sessionId: 's-1', address: { kind: 'session', sessionId: 's-2' } } }, parameters: [{ name: 'req', wire: 'req' }] })
  } catch (e: any) {
    rBothErr = e.message
  }
  emit(id, 1, 'metadata_and_resolver', {
    injectLen: SessionController.inject.length,
    injectFirst: SessionController.inject[0],
    injectLast: SessionController.inject[SessionController.inject.length - 1],
    methodCount: methods.length,
    hasControlStream: methods.includes('control:stream'),
    hasFollowStream: methods.includes('follow:stream'),
    hasObserveEventStream: methods.includes('observeEvent:stream'),
    hasObserveProjStream: methods.includes('observeProjections:stream'),
    hasObserveStateStream: methods.includes('observeState:stream'),
    hasPromptRpc: methods.includes('prompt:rpc'),
    hasNotFoundExport: typeof ApiSessionNotFound === 'function',
    hasFileRefsExport: typeof SessionFileReferences === 'function',
    hasSkillCatExport: typeof SessionSkillCatalog === 'function',
    canOpenFalse: sc.canOpenWorkspacePath(),
    rDirect,
    rObjSid,
    rAddrSess,
    rAddrSub,
    rBothErr,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_list_search_and_default_model'
  const { ctx, events } = makeBaseCtx({
    settings: { describe: () => [] },
    credentials: { describe: async () => ({ configured: false }) },
  })
  const sc = new SessionController(ctx, {}, {
    canOpenPath: () => true,
    openPath: async () => {},
  })
  ;(sc as any).ctx = ctx
  ;(sc as any).listState = {
    list: async () => [{ sessionId: 's-allow' }, { sessionId: 's-deny' }],
    search: async () => ({ items: [{ sessionId: 's-allow' }, { sessionId: 's-deny' }], hasMore: true, nextCursor: 'c2' }),
  }
  const ac = new AbortController()
  const listRes = await sc.list({}, ac.signal)
  const searchRes = await sc.search({ query: 'hi' }, ac.signal)
  await sc.initializeDefaultModel()
  const saved = events.find(e => e[0] === 'saveSelection') as any[]
  const { ctx: emptyCtx } = makeBaseCtx({
    settings: { describe: () => [] },
    credentials: { describe: async () => ({ configured: false }) },
    llm: {
      listProviders: () => [{ id: 'deepseek-account', name: 'DS' }],
      listConfigurableProviders: () => [],
      listModels: async () => [],
      resolveModelInfo: async () => ({}),
    },
  })
  const scEmpty = new SessionController(emptyCtx, {}, {})
  let emptyCode = ''
  try {
    await scEmpty.initializeDefaultModel()
  } catch (e: any) {
    emptyCode = e instanceof RemoteError ? e.code : String(e)
  }
  emit(id, 1, 'list_search_and_idm', {
    listIds: listRes.items.map(i => i.sessionId),
    searchIds: searchRes.items.map(i => i.sessionId),
    searchHasMore: searchRes.hasMore,
    savedSelection: saved ? saved[1] : null,
    emptyCode,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_desktop_path_open_and_apps'
  const calls: string[] = []
  const { ctx } = makeBaseCtx()
  const sc = new SessionController(ctx, {}, {
    canOpenPath: () => true,
    openPath: async (p) => { calls.push(`open:${p}`) },
    revealPath: async (p) => { calls.push(`reveal:${p}`) },
    openFileApplication: async (p, app) => { calls.push(`app:${app}:${p}`) },
    fileApplications: async () => [{ name: 'VSCode', isDefault: true }] as any,
  })
  const ac = new AbortController()
  const rOpen = await sc.openWorkspacePath({ path: '/tmp/ok.txt' }, ac.signal)
  const rRev = await sc.openWorkspacePath({ path: '/tmp/ok.txt', action: 'reveal' }, ac.signal)
  const rApp = await sc.openWorkspacePath({ path: '/tmp/ok.txt', application: 'Code' }, ac.signal)
  const apps = await sc.workspacePathApplications({ path: '/tmp/ok.txt' }, ac.signal)
  let emptyCode = ''
  try {
    await sc.openWorkspacePath({ path: '' }, ac.signal)
  } catch (e: any) {
    emptyCode = e.code
  }
  let badCode = ''
  try {
    await sc.openWorkspacePath({ path: '/tmp/bad.txt' }, ac.signal)
  } catch (e: any) {
    badCode = e.code
  }
  const ab = new AbortController()
  ab.abort()
  let abortCode = ''
  try {
    await sc.openWorkspacePath({ path: '/tmp/ok.txt' }, ab.signal)
  } catch (e: any) {
    abortCode = e.code
  }
  const { ctx: ctxOff } = makeBaseCtx()
  const scOff = new SessionController(ctxOff, { nativeOpen: false }, {})
  const appsOff = await scOff.workspacePathApplications({ path: '/tmp/ok.txt' }, ac.signal)
  emit(id, 1, 'desktop_open_and_apps', {
    rOpen: rOpen.opened,
    rRev: rRev.opened,
    rApp: rApp.opened,
    callCount: calls.length,
    appsCount: apps.length,
    appsFirst: apps[0]?.name ?? '',
    emptyCode,
    badCode,
    abortCode,
    appsOffLen: appsOff.length,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_fork_prompt_and_control_filter'
  const { ctx } = makeBaseCtx({
    sessionPersistence: {
      stat: async (sid: string) => (sid === 's-mig' ? { formatStatus: 'migration-required' } : { formatStatus: 'current' }),
    },
  })
  const recorded: any[] = []
  const sc = new SessionController(ctx, {}, {})
  ;(sc as any).commands = {
    fork: async (req: any) => ({ sessionId: `forked:${req.sessionId}` }),
    prompt: async (req: any, src: any) => { recorded.push({ req, src }); return { accepted: true } },
  }
  ;(sc as any).controlState = {
    control: async function* () {
      yield { type: 'baseline', value: { revision: 1, projections: { 's-allow': { a: 1 }, 's-deny': { a: 2 } } } }
      yield { type: 'projection', sessionId: 's-deny', key: 'x', value: 1 }
      yield { type: 'projection', sessionId: 's-allow', key: 'x', value: 2 }
    },
  }
  let migCode = ''
  try {
    await sc.fork({ sessionId: 's-mig' as any, allowMigration: false })
  } catch (e: any) {
    migCode = e.code
  }
  const ac = new AbortController()
  let wsErr = ''
  try {
    await sc.prompt({ sessionId: 's-1' as any, requestId: 'r1' as any, content: [{ type: 'text', text: '   ' }], mode: 'steer' }, ac.signal)
  } catch (e: any) {
    wsErr = e.code
  }
  let tzErr = ''
  try {
    await sc.prompt({ sessionId: 's-1' as any, requestId: 'r2' as any, content: [{ type: 'text', text: 'hi' }], mode: 'steer', clientTimeZone: 'Not/A_Real_Zone' }, ac.signal)
  } catch (e: any) {
    tzErr = e.code
  }
  const pOk = await sc.prompt({ sessionId: 's-1' as any, requestId: 'r3' as any, content: [{ type: 'text', text: 'hi' }], mode: 'steer', clientTimeZone: 'Asia/Chongqing' }, ac.signal)
  const pRetry = await sc.prompt({ sessionId: 's-1' as any, requestId: 'r4' as any, content: [], mode: 'steer' }, ac.signal)
  const ctrlIter = sc.control(ac.signal) as AsyncIterableIterator<any>
  const ctrlSelfIter = ctrlIter[Symbol.asyncIterator]() === ctrlIter
  const frames: any[] = []
  for await (const f of ctrlIter) {
    frames.push(f)
  }
  emit(id, 1, 'fork_prompt_and_control', {
    migCode,
    wsErr,
    tzErr,
    pOkAccepted: pOk.accepted,
    pOkSrcKind: recorded[0].src.kind,
    pOkTz: recorded[0].src.clientTimeZone,
    pOkHasPrincipal: 'principal' in recorded[0].src,
    pRetryAccepted: pRetry.accepted,
    pRetrySrcKind: recorded[1].src.kind,
    pRetryHasTz: 'clientTimeZone' in recorded[1].src,
    ctrlSelfIter,
    frameCount: frames.length,
    baselineKeys: Object.keys(frames[0].value.projections),
    secondFrameSession: frames[1].sessionId,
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
