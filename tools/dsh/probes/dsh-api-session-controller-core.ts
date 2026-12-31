import { Context } from './rc/vendor/cordis/src/index.ts'
import { remoteErrorOf } from './rc/packages/typert/protocol/src/index.ts'
const REMOTE_METHOD_DESCRIPTOR = '@deepseek-ai/dsh-typert-protocol/remote-methods'
import { FsError } from './rc/packages/fs/fs/src/index.ts'
import { ArchivedSessionGate, underArchivedSession } from './rc/packages/api/session-controller/src/archived-session-gate.ts'
import { SessionAssistantStreamAccumulator } from './rc/packages/api/session-controller/src/assistant-stream.ts'
import {
  buildModelCatalog,
  hasProviderApiKey,
  modelAvailable,
} from './rc/packages/api/session-controller/src/catalog.ts'
import { continuationProjectionDefinition } from './rc/packages/api/session-controller/src/continuation.ts'
import { SessionControlController } from './rc/packages/api/session-controller/src/control.ts'
import { SessionFileReferences } from './rc/packages/api/session-controller/src/file-references.ts'
import {
  DEFAULT_MAX_MESSAGES,
  addressId,
  entryFor,
  pageRecords,
  paginate,
  rejectNotFound,
  validateAddress,
  validateHistoryWindow,
} from './rc/packages/api/session-controller/src/history.ts'
import { SessionMediaReferences } from './rc/packages/api/session-controller/src/media-references.ts'

function emit(cid: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: cid, step, op, ...fields })}`)
}

async function flush(): Promise<void> {
  for (let i = 0; i < 40; i += 1) await Promise.resolve()
}

function errCodeOf(err: unknown): string {
  const re = remoteErrorOf(err)
  if (re !== undefined) return re.code
  if (err && typeof err === 'object' && 'code' in err && typeof (err as any).code === 'string') {
    return (err as any).code
  }
  return err instanceof Error ? err.message : String(err)
}

function errNameOf(err: unknown): string {
  return err && typeof err === 'object' && 'name' in err ? String((err as any).name) : ''
}

function catchCode(fn: () => void): string {
  try {
    fn()
    return 'NO_ERR'
  } catch (err) {
    return errCodeOf(err)
  }
}

async function catchCodeAsync(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn()
    return 'NO_ERR'
  } catch (err) {
    return errCodeOf(err)
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_gate_and_assistant_stream'
  // Step 1: archived-session-gate
  const sessMap = new Map<string, any>([
    ['s-arch', { header: { id: 's-arch', origin: 'user' } }],
    ['s-live', { header: { id: 's-live', origin: 'user' } }],
    ['s-sub-arch', { header: { id: 's-sub-arch', origin: 'subagent', parentSession: 's-arch' } }],
    ['s-sub-miss', { header: { id: 's-sub-miss', origin: 'subagent', parentSession: 's-gone' } }],
    ['s-fork', { header: { id: 's-fork', origin: 'fork', parentSession: 's-arch' } }],
    ['s-cyc-a', { header: { id: 's-cyc-a', origin: 'subagent', parentSession: 's-cyc-b' } }],
    ['s-cyc-b', { header: { id: 's-cyc-b', origin: 'subagent', parentSession: 's-cyc-a' } }],
  ])
  const listeners: Record<string, Array<(payload: any, next: any) => any>> = {}
  const ctx: any = {
    workspaceRegistry: { archivedSessionIds: ['s-arch', 's-gone'] },
    sessions: { get: (id: string) => sessMap.get(id) },
    on: (ev: string, fn: any) => {
      ;(listeners[ev] ??= []).push(fn)
    },
  }
  const agent = (id: string): any => ({ session: sessMap.get(id) })
  const rDirect = underArchivedSession(ctx, agent('s-arch'))
  const rLive = underArchivedSession(ctx, agent('s-live'))
  const rSubArch = underArchivedSession(ctx, agent('s-sub-arch'))
  const rSubMiss = underArchivedSession(ctx, agent('s-sub-miss'))
  const rFork = underArchivedSession(ctx, agent('s-fork'))
  const rCyc = underArchivedSession(ctx, agent('s-cyc-a'))
  ArchivedSessionGate.apply(ctx)
  const hook = listeners['agent/pre-step'][0]
  const pRej = await hook({ agent: agent('s-sub-arch') }, async () => ({ kind: 'allow' }))
  const pAllow = await hook({ agent: agent('s-live') }, async () => ({ kind: 'allow' }))
  emit(cid, 1, 'gate', {
    name: ArchivedSessionGate.name,
    inject: [...ArchivedSessionGate.inject],
    direct: rDirect,
    live: rLive,
    subArch: rSubArch,
    subMiss: rSubMiss,
    fork: rFork,
    cyc: rCyc,
    hookRej: pRej.kind,
    hookAllow: pAllow.kind,
  })

  // Step 2: assistant-stream
  const acc = new SessionAssistantStreamAccumulator()
  const s0 = acc.snapshot()
  acc.accept({ type: 'start', revision: 1, attemptId: 'att-1', turn: 1, step: 2 } as any, 7 as any)
  const s1 = acc.snapshot()
  acc.accept({
    type: 'chunk',
    revision: 2,
    attemptId: 'att-1',
    index: 0,
    time: 100,
    chunk: { type: 'text-delta', index: 0, text: 'hi' },
  } as any, 7 as any)
  const s2a = acc.snapshot()
  const s2b = acc.snapshot()
  acc.accept({ type: 'chunk', revision: 5, attemptId: 'att-1', index: 1, time: 101, chunk: { type: 'text-delta', index: 0, text: 'x' } } as any, 7 as any)
  const sGap = acc.snapshot()
  acc.accept({ type: 'start', revision: 1, attemptId: 'att-2', turn: 2, step: 1 } as any, 12 as any)
  acc.accept({
    type: 'chunk',
    revision: 2,
    attemptId: 'att-2',
    index: 5,
    time: 200,
    chunk: { type: 'text-delta', index: 0, text: 'bad' },
  } as any, 12 as any)
  const sBadIdx = acc.snapshot()
  acc.accept({ type: 'end', revision: 3, attemptId: 'att-2' } as any, 12 as any)
  const sEnd = acc.snapshot()
  emit(cid, 2, 'assistant_stream', {
    rev0: s0.revision,
    has0: s0.activeAttempt !== undefined,
    rev1: s1.revision,
    att1Id: s1.activeAttempt?.attemptId ?? null,
    att1Seq: s1.activeAttempt?.startedAfterSeq ?? null,
    att1Next: s1.activeAttempt?.nextIndex ?? null,
    rev2: s2a.revision,
    s2CachedSame: s2a === s2b,
    att2Next: s2a.activeAttempt?.nextIndex ?? null,
    gapRev: sGap.revision,
    gapHas: sGap.activeAttempt !== undefined,
    badIdxRev: sBadIdx.revision,
    badIdxHas: sBadIdx.activeAttempt !== undefined,
    endRev: sEnd.revision,
    endHas: sEnd.activeAttempt !== undefined,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_catalog_and_continuation'
  // Step 1: catalog
  const llm: any = {
    listProviders: () => [
      { id: 'ds', name: 'DeepSeek' },
      { id: 'empty', name: 'Empty' },
      { id: 'boom', name: 'Boom' },
      { id: 'syncboom', name: 'SyncBoom' },
    ],
    listModels: (pid: string) => {
      if (pid === 'syncboom') throw new Error('sync boom')
      if (pid === 'ds') return Promise.resolve([{ id: 'm1', name: 'Model 1', description: 'fast', badge: 'new' }])
      if (pid === 'empty') return Promise.resolve([])
      return Promise.reject(new Error('provider down'))
    },
    resolveModelInfo: async (_pid: string, _mid: string) => ({
      reasoning: {
        efforts: [{ id: 'low', name: 'Low', description: 'quick' }, { id: 'high', name: 'High' }],
        defaultEffort: 'low',
      },
    }),
    listConfigurableProviders: () => [
      { provider: 'deepseek-account', settingsNs: 'acct', settingsPath: ['acct'] },
      { provider: 'openai', settingsNs: 'llm', settingsPath: ['providers', 'openai'] },
      { provider: 'anthropic', settingsNs: 'llm', settingsPath: ['providers', 'anthropic'] },
    ],
  }
  const catCtx: any = {
    llm,
    agentDefaultModel: { currentSelection: () => ({ provider: 'ds', model: 'm1' }) },
    get: (k: string) => {
      if (k === 'settings') {
        return {
          describe: () => [
            { ns: 'acct', value: { acct: { apiKeyEnv: 'ACCT_KEY' } } },
            { ns: 'llm', value: { providers: { openai: { apiKeyEnv: 'OPENAI_KEY' }, anthropic: { apiKeyEnv: 'ANT_KEY' } } } },
          ],
        }
      }
      if (k === 'credentials') {
        return { describe: async (ref: string) => ({ configured: ref === 'ANT_KEY' }) }
      }
      return undefined
    },
  }
  const catalog = await buildModelCatalog(catCtx)
  const avOk = await modelAvailable(catCtx, { provider: 'ds', model: 'm1' })
  const avNoModel = await modelAvailable(catCtx, { provider: 'ds', model: 'missing' })
  const avNoProv = await modelAvailable(catCtx, { provider: 'none', model: 'm1' })
  const avErr = await catchCodeAsync(() => modelAvailable(catCtx, { provider: 'boom', model: 'm1' }))
  const hasKeyTrue = await hasProviderApiKey(catCtx)
  const missingCredCtx: any = { ...catCtx, get: () => undefined }
  const hasKeyMiss = await catchCodeAsync(() => hasProviderApiKey(missingCredCtx))
  const noKeyCtx: any = {
    ...catCtx,
    get: (k: string) => k === 'credentials'
      ? { describe: async () => ({ configured: false }) }
      : catCtx.get(k),
  }
  const hasKeyFalse = await hasProviderApiKey(noKeyCtx)
  const emptyCfgCtx: any = {
    ...catCtx,
    llm: { ...llm, listConfigurableProviders: () => [] },
  }
  const emptyKeyP = hasProviderApiKey(emptyCfgCtx)
  const emptyKeyIsPromise = typeof (emptyKeyP as any)?.then === 'function'
  const emptyKeyVal = await emptyKeyP
  emit(cid, 1, 'catalog', {
    defProv: catalog.default.provider,
    defModel: catalog.default.model,
    routable: catalog.routableProviders,
    grpCount: catalog.groups.length,
    m1Badge: catalog.groups[0].models[0].badge,
    m1DefEffort: catalog.groups[0].models[0].reasoning?.defaultEffort ?? null,
    m1EffCount: catalog.groups[0].models[0].reasoning?.efforts.length ?? 0,
    failId: catalog.failures[0].id,
    failMsg: catalog.failures[0].message,
    failCount: catalog.failures.length,
    syncFailMsg: catalog.failures[1].message,
    avOk,
    avNoModel,
    avNoProv,
    avErr,
    hasKeyTrue,
    hasKeyMiss,
    hasKeyFalse,
    emptyKeyIsPromise,
    emptyKeyVal,
  })

  // Step 2: continuation
  const def = continuationProjectionDefinition
  const sInit = def.init()
  const sUnrel = def.apply(sInit, { type: 'tool/result', seq: 1 } as any)
  const sUserEmpty = def.apply(sInit, { type: 'user/message', seq: 1, surfaceOp: 'append', data: { source: { kind: 'user' }, content: [] } } as any)
  const sRetryNonEmpty = def.apply(sInit, { type: 'user/message', seq: 1, surfaceOp: 'append', data: { source: { kind: 'retry' }, content: [1] } } as any)
  const sRetryEmpty = def.apply(sInit, { type: 'user/message', seq: 2, surfaceOp: 'append', data: { source: { kind: 'retry' }, content: [] } } as any)
  const sAdm = def.apply(sInit, { type: 'user/message', seq: 3, surfaceOp: 'append', data: { source: { kind: 'user' }, content: ['hi'] } } as any)
  const sAtt = def.apply(sAdm, { type: 'assistant/attempt', seq: 4 } as any)
  const sAttAgain = def.apply(sAtt, { type: 'assistant/attempt', seq: 5 } as any)
  const sEndOk = def.apply(sAtt, { type: 'turn/end', seq: 6, data: { reason: { kind: 'error', error: { code: 'RATE_LIMIT' } } } } as any)
  const sStepReset = def.apply(sAtt, { type: 'step/start', seq: 5 } as any)
  const sEndAfterReset = def.apply(sStepReset, { type: 'turn/end', seq: 6, data: { reason: { kind: 'error', error: { code: 'RATE_LIMIT' } } } } as any)
  const sEndNonCont = def.apply(sAtt, { type: 'turn/end', seq: 6, data: { reason: { kind: 'error', error: { code: 'CANCELLED' } } } } as any)
  const sTurnReset = def.apply(sEndOk, { type: 'turn/start', seq: 7 } as any)
  const parsed = def.stateSchema.parse({ admitted: true, failedAttempt: false, ending: 9 })
  const parseBadErr = catchCode(() => { def.stateSchema.parse({ admitted: true, failedAttempt: false, ending: -1 }) })
  emit(cid, 2, 'continuation', {
    key: def.key,
    stateVersion: def.stateVersion,
    unrelSame: sUnrel === sInit,
    userEmptyAdm: sUserEmpty.admitted,
    retryNonEmptyAdm: sRetryNonEmpty.admitted,
    retryEmptyAdm: sRetryEmpty.admitted,
    attSame: sAttAgain === sAtt,
    endSeq: def.wire.view(sEndOk),
    endAfterReset: sEndAfterReset.ending,
    endNonCont: sEndNonCont.ending,
    turnResetEnding: sTurnReset.ending,
    parsedEnding: parsed.ending,
    parseBadThrew: parseBadErr !== 'NO_ERR',
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_control_and_file_references'
  // Step 1: control
  let onChangedCb: any
  let disposeCb: any
  const ctlCtx: any = {
    sessions: { list: () => [{ id: 's1' }] },
    sessionProjections: {
      snapshot: () => ({ asOfSeq: 4, values: { title: 'demo' } }),
      onEventChanged: (cb: any) => { onChangedCb = cb },
    },
    effect: (fn: any) => { disposeCb = fn() },
  }
  const ctrl = new SessionControlController(ctlCtx)
  const ac1 = new AbortController()
  const it1 = ctrl.control(ac1.signal)[Symbol.asyncIterator]()
  const b1 = await it1.next()
  const b1Val = b1.value as any
  onChangedCb({ id: 's1' }, { title: 'updated' }, 5)
  const p1 = await it1.next()
  await it1.return!()
  onChangedCb({ id: 's1' }, { title: 'after-return' }, 6)
  const afterRet = await it1.next()

  const acAb = new AbortController()
  acAb.abort()
  const itAb = ctrl.control(acAb.signal)[Symbol.asyncIterator]()
  let abErrName = 'NO_ERR'
  try {
    await itAb.next()
  } catch (e) {
    abErrName = errNameOf(e)
  }

  const ac2 = new AbortController()
  const it2 = ctrl.control(ac2.signal)[Symbol.asyncIterator]()
  await it2.next()
  onChangedCb({ id: 's1' }, { title: 'pre-dispose' }, 7)
  disposeCb()
  const dFrame = await it2.next()
  const dEnd = await it2.next()
  emit(cid, 1, 'control', {
    bType: b1Val.type,
    bSeq: b1Val.value.projections.s1.asOfSeq,
    bTitle: b1Val.value.projections.s1.values.title,
    bNullProto: Object.getPrototypeOf(b1Val.value.projections) === null,
    pType: (p1.value as any).type,
    pSeq: (p1.value as any).seq,
    pTitle: (p1.value as any).changes.title,
    afterRetDone: afterRet.done,
    abErrName,
    dSeq: (dFrame.value as any).seq,
    dEndDone: dEnd.done,
  })

  // Step 2: file-references
  const frCtx = new Context()
  const seenCalls: Array<{ agentId: string; query: string; aborted: boolean }> = []
  frCtx.provide('fileReferences', {
    list: async (agent: any, query: string, signal: AbortSignal) => {
      seenCalls.push({ agentId: agent.id, query, aborted: signal.aborted })
      return [{ path: `src/${query}.ts`, kind: 'file' }]
    },
  })
  frCtx.provide('typert', {})
  const fr = new SessionFileReferences(frCtx)
  const frAc = new AbortController()
  const cands = await fr.list({ id: 'ag-1' } as any, 'main', frAc.signal)
  const protoDesc = (SessionFileReferences.prototype as any)[REMOTE_METHOD_DESCRIPTOR]
  emit(cid, 2, 'file_references', {
    inject: [...SessionFileReferences.inject],
    candPath: cands[0].path,
    seenQuery: seenCalls[0].query,
    seenAgent: seenCalls[0].agentId,
    seenAborted: seenCalls[0].aborted,
    descVer: protoDesc.version,
    descMethod: protoDesc.methods[0].method,
    descKind: protoDesc.methods[0].invocation.kind,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case4(): Promise<void> {
  const cid = 'case_4_media_references_and_history'
  // Step 1: media-references
  let routeSpec: any
  const mrCtx: any = {
    attachments: { imageLimits: { maxImageBytes: 100 } },
    connection: { fetch: { register: (spec: any) => { routeSpec = spec } } },
    effect: (fn: any) => fn(),
    fs: {
      resolve: (p: string) => {
        if (p === '/err/sync-sandbox') throw new FsError('sync denied', 'FS_SANDBOX_DENIED')
        if (p === '/err/sandbox') return Promise.reject(new FsError('denied', 'FS_SANDBOX_DENIED'))
        if (p === '/err/abort') return Promise.reject(new FsError('aborted', 'FS_ABORTED'))
        if (p === '/err/raw') return Promise.reject(new Error('boom'))
        return Promise.resolve({ displayPath: p, key: p })
      },
      stat: async (t: any) => {
        if (t.key === '/missing') return undefined
        if (t.key === '/dir') return { type: 'directory', size: 0, version: 'v1' }
        if (t.key === '/big') return { type: 'file', size: 101, version: 'v1' }
        if (t.key === '/img/a.png') return { type: 'file', size: 3, version: 'v42' }
        return { type: 'file', size: 2, version: 'v1' }
      },
      readBytes: async () => new Uint8Array([1, 2, 3]),
    },
  }
  SessionMediaReferences.apply(mrCtx)
  const req = (method: string, url: string) => ({ method, url, signal: new AbortController().signal })
  const rNoPath = await routeSpec.fetch(req('GET', 'http://local/api/file'))
  const rRel = await routeSpec.fetch(req('GET', 'http://local/api/file?path=rel.png'))
  const rMiss = await routeSpec.fetch(req('GET', 'http://local/api/file?path=/missing'))
  const rDir = await routeSpec.fetch(req('GET', 'http://local/api/file?path=/dir'))
  const rBig = await routeSpec.fetch(req('GET', 'http://local/api/file?path=/big'))
  const rRedir = await routeSpec.fetch(req('GET', 'http://local/api/file?path=/img/a.png'))
  const rHead = await routeSpec.fetch(req('HEAD', 'http://local/api/file?path=/img/a.png&v=v42'))
  const rGet = await routeSpec.fetch(req('GET', 'http://local/api/file?path=/img/a.png&v=v42'))
  const rSbx = await routeSpec.fetch(req('GET', 'http://local/api/file?path=/err/sandbox'))
  const rSyncP = routeSpec.fetch(req('GET', 'http://local/api/file?path=/err/sync-sandbox'))
  const syncFsIsPromise = typeof rSyncP?.then === 'function'
  const rSyncSbx = await rSyncP
  const rUtf8Redir = await routeSpec.fetch(req('GET', 'http://local/api/file?path=/tmp/caf%C3%A9.png'))
  const rAbt = await routeSpec.fetch(req('GET', 'http://local/api/file?path=/err/abort'))
  const rawErr = await catchCodeAsync(() => routeSpec.fetch(req('GET', 'http://local/api/file?path=/err/raw')))
  emit(cid, 1, 'media_references', {
    routePath: routeSpec.path,
    sNoPath: rNoPath.status,
    sRel: rRel.status,
    sMiss: rMiss.status,
    sDir: rDir.status,
    sBig: rBig.status,
    sRedir: rRedir.status,
    loc: rRedir.headers.get('Location'),
    sHead: rHead.status,
    headType: rHead.headers.get('Content-Type'),
    headLen: rHead.headers.get('Content-Length'),
    sGet: rGet.status,
    getLen: rGet.headers.get('Content-Length'),
    getBodyLen: (await rGet.arrayBuffer()).byteLength,
    sSbx: rSbx.status,
    syncFsIsPromise,
    sSyncSbx: rSyncSbx.status,
    utf8Loc: rUtf8Redir.headers.get('Location'),
    sAbt: rAbt.status,
    rawErr,
  })

  // Step 2: history
  const wBadMax = catchCode(() => validateHistoryWindow({ maxMessages: 0 }))
  const wBadMin = catchCode(() => validateHistoryWindow({ maxMessages: 5, turnWindow: { minMessages: 6, minTurns: 1 } }))
  const idSess = addressId({ kind: 'session', sessionId: 's1' as any })
  const idSub = addressId({ kind: 'subagent', parentSessionId: 'p1' as any, childSessionId: 'c1' as any, mode: 'sync' as any })
  const vaSubInSess = catchCode(() => validateAddress({ kind: 'session', sessionId: 'c1' as any }, { origin: 'subagent' } as any, 0 as any, undefined))
  const vaWrongParent = catchCode(() => validateAddress({ kind: 'subagent', parentSessionId: 'p1' as any, childSessionId: 'c1' as any, mode: 'unknown' as any }, { origin: 'subagent', parentSession: 'p2' } as any, 0 as any, undefined))
  const vaCorrupt = catchCode(() => validateAddress({ kind: 'subagent', parentSessionId: 'p1' as any, childSessionId: 'c1' as any, mode: 'unknown' as any }, { origin: 'subagent', parentSession: 'p1' } as any, 0 as any, { values: { subagent: null } } as any))
  const vaStale = catchCode(() => validateAddress({ kind: 'subagent', parentSessionId: 'p1' as any, childSessionId: 'c1' as any, mode: 'unknown' as any }, { origin: 'subagent', parentSession: 'p1' } as any, 5 as any, { values: { subagent: { seq: 4, mode: 'sync' } } } as any))
  const vaMode = catchCode(() => validateAddress({ kind: 'subagent', parentSessionId: 'p1' as any, childSessionId: 'c1' as any, mode: 'async' as any }, { origin: 'subagent', parentSession: 'p1' } as any, 0 as any, { values: { subagent: { seq: 1, mode: 'sync' } } } as any))
  const nfSess = catchCode(() => rejectNotFound({ kind: 'session', sessionId: 's9' as any }))
  const nfSub = catchCode(() => rejectNotFound({ kind: 'subagent', parentSessionId: 'p1' as any, childSessionId: 'c9' as any, mode: 'sync' as any }))
  const evs: any[] = [
    { type: 'turn/start', seq: 0 },
    { type: 'user/message', seq: 1, surfaceOp: 'append' },
    { type: 'assistant/message', seq: 2, surfaceOp: 'append', sourceEventSeqs: [1] },
    { type: 'turn/start', seq: 3 },
    { type: 'user/message', seq: 4, surfaceOp: 'append' },
    { type: 'assistant/message', seq: 5, surfaceOp: 'append' },
  ]
  const pg1 = paginate(evs, undefined, 1, 5 as any)
  const pgSrc = paginate(evs, 3 as any, 1, 5 as any)
  const pgWin = paginate(evs, undefined, 10, 5 as any, { minMessages: 2, minTurns: 1 })
  const recs = pageRecords([entryFor(evs[0]).event as any])
  emit(cid, 2, 'history', {
    defMax: DEFAULT_MAX_MESSAGES,
    wBadMax,
    wBadMin,
    idSess,
    idSub,
    vaSubInSess,
    vaWrongParent,
    vaCorrupt,
    vaStale,
    vaMode,
    nfSess,
    nfSub,
    pg1First: pg1.events[0].seq,
    pg1Len: pg1.events.length,
    pg1More: pg1.hasMore,
    pgSrcFirst: pgSrc.events[0].seq,
    pgSrcLen: pgSrc.events.length,
    pgSrcMore: pgSrc.hasMore,
    pgWinFirst: pgWin.events[0].seq,
    pgWinMore: pgWin.hasMore,
    recType: recs[0].type,
    recSeq: (recs[0].event as any).seq,
  })
  console.log(`CASE_PASS|${cid}`)
}

await case1()
await flush()
await case2()
await flush()
await case3()
await flush()
await case4()
await flush()
console.log('ALL_SPEC_PASS|4')
