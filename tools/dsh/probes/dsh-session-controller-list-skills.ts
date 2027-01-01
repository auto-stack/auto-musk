import { Context } from './rc/vendor/cordis/src/index.ts'
import { SessionQueryError } from './rc/packages/session-query/session-query/src/config.ts'
import { SessionSkillCatalog } from './rc/packages/api/session-controller/src/skill-catalog.ts'
import {
  ApiSessionList,
  applySessionListMetadata,
  truncateUnicodeCodePoints,
} from './rc/packages/api/session-controller/src/list.ts'
const REMOTE_METHOD_DESCRIPTOR = '@deepseek-ai/dsh-typert-protocol/remote-methods'

function emit(caseId: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...payload })}`)
}

function makeAbortSignal(aborted: boolean, reason?: unknown): AbortSignal {
  return {
    aborted,
    reason,
    throwIfAborted() {
      if (this.aborted) throw this.reason ?? new Error('aborted')
    },
  } as unknown as AbortSignal
}

function bindCtxProps(ctx: any, props: Record<string, unknown>): any {
  for (const [k, v] of Object.entries(props)) {
    ctx[k] = v
  }
  return ctx
}

async function case1(): Promise<void> {
  const id = 'case_1_skill_catalog_cold_and_live'
  const disposed: string[] = []
  const asyncDisposed: string[] = []
  const obsCold: any = {
    source: 'prepared',
    header: { id: 's-cold', cwd: '/hdr-cwd' },
    projections: { values: { workingDirectory: '/proj-cwd', agentPreset: 'preset-a' } },
    [Symbol.dispose]() { disposed.push('cold') },
  }
  const seenListReqs: any[] = []
  const fakeSkills = {
    async list(req: any) {
      seenListReqs.push({ cwd: req.cwd, hasScope: req.scope !== undefined, scopeKind: req.scope?.kind })
      return [
        { name: 'alpha', path: '/a', description: 'A', whenToUse: 'always', invocation: { userInvocable: true, modelInvocable: true } },
        { name: 'hidden', description: 'H', invocation: { userInvocable: false, modelInvocable: true } },
        { name: 'beta', description: 'B', invocation: { userInvocable: true, modelInvocable: false } },
      ]
    },
  }
  const fakePresets = {
    serviceFor(live: any, svc: string) {
      if (live && svc === 'skills') return {
        async list(req: any) {
          seenListReqs.push({ cwd: req.cwd, hasScope: req.scope !== undefined, scopeKind: 'live-scoped' })
          return [
            { name: 'scoped-1', path: '/s1', description: 'S1', invocation: { userInvocable: true, modelInvocable: false } },
          ]
        },
      }
      return undefined
    },
    async acquireScope(preset?: string) {
      return {
        key: { kind: `lease:${preset}` },
        async [Symbol.asyncDispose]() { asyncDisposed.push(String(preset)) },
      }
    },
  }
  const ctxCold = bindCtxProps(new Context(), {
    agents: { get: () => undefined },
    sessionQuery: { observeSession: async () => obsCold },
    workingDirectory: { defaultDirectory: '/def', ensure: async () => '/ensured' },
    get(name: string) {
      if (name === 'agentPresets') return fakePresets
      if (name === 'skills') return fakeSkills
      return undefined
    },
  })
  const svcCold = new SessionSkillCatalog(ctxCold)
  const coldRes = await svcCold.list({ sessionId: 's-cold' as any }, makeAbortSignal(false))
  const desc = (SessionSkillCatalog.prototype as any)[REMOTE_METHOD_DESCRIPTOR]
  emit(id, 1, 'skill_catalog_cold', {
    skills: coldRes.skills,
    disposed: disposed.slice(),
    asyncDisposed: asyncDisposed.slice(),
    seenReq: seenListReqs[0],
    remoteMethods: desc.methods.map((m: any) => m.method),
  })

  const liveAgent = { session: { id: 's-live' } }
  const obsLive: any = {
    source: 'live',
    header: { id: 's-live', cwd: '/hdr-live' },
    projections: { values: { workingDirectory: '/old-cwd' } },
    [Symbol.dispose]() { disposed.push('live') },
  }
  const ctxLive = bindCtxProps(new Context(), {
    agents: { get: () => liveAgent },
    sessionQuery: { observeSession: async () => obsLive },
    workingDirectory: { defaultDirectory: '/def', ensure: async () => '/live-ensured' },
    get(name: string) {
      if (name === 'agentPresets') return fakePresets
      if (name === 'skills') return fakeSkills
      return undefined
    },
  })
  const svcLive = new SessionSkillCatalog(ctxLive)
  const liveRes = await svcLive.list({ sessionId: 's-live' as any }, makeAbortSignal(false))
  emit(id, 2, 'skill_catalog_live', {
    skills: liveRes.skills,
    disposed: disposed.slice(),
    seenReq: seenListReqs[1],
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_skill_catalog_errors_and_missing_registry'
  const ctxNf = bindCtxProps(new Context(), {
    agents: { get: () => undefined },
    sessionQuery: {
      observeSession: async () => {
        throw new SessionQueryError('missing', 'SESSION_QUERY_SESSION_NOT_FOUND')
      },
    },
    workingDirectory: { defaultDirectory: '/def', ensure: async () => '/def' },
    get: () => undefined,
  })
  const svcNf = new SessionSkillCatalog(ctxNf)
  let nfCode = ''
  let nfSid = ''
  try { await svcNf.list({ sessionId: 'nope' as any }, makeAbortSignal(false)) } catch (e: any) {
    nfCode = e.code
    nfSid = e.details.sessionId
  }

  let disposedOnNoProj = false
  const ctxNoProj = bindCtxProps(new Context(), {
    agents: { get: () => undefined },
    sessionQuery: {
      observeSession: async () => ({
        header: { id: 's1' },
        [Symbol.dispose]() { disposedOnNoProj = true },
      }),
    },
    workingDirectory: { defaultDirectory: '/def', ensure: async () => '/def' },
    get: () => undefined,
  })
  let noProjCode = ''
  try { await new SessionSkillCatalog(ctxNoProj).list({ sessionId: 's1' as any }, makeAbortSignal(false)) } catch (e: any) {
    noProjCode = e.code
  }
  emit(id, 1, 'skill_catalog_inspect_errors', {
    nfCode,
    nfSid,
    noProjCode,
    disposedOnNoProj,
  })

  const obsOk = {
    header: { id: 's2', cwd: '/c' },
    projections: { values: {} },
    [Symbol.dispose]() {},
  }
  const ctxNoReg = bindCtxProps(new Context(), {
    agents: { get: () => undefined },
    sessionQuery: { observeSession: async () => obsOk },
    workingDirectory: { defaultDirectory: '/def', ensure: async () => '/def' },
    get: () => undefined,
  })
  let noRegCode = ''
  try { await new SessionSkillCatalog(ctxNoReg).list({ sessionId: 's2' as any }, makeAbortSignal(false)) } catch (e: any) {
    noRegCode = e.code
  }

  let leaseDisposedOnFail = false
  const ctxListFail = bindCtxProps(new Context(), {
    agents: { get: () => undefined },
    sessionQuery: { observeSession: async () => obsOk },
    workingDirectory: { defaultDirectory: '/def', ensure: async () => '/def' },
    get(name: string) {
      if (name === 'agentPresets') return {
        async acquireScope() {
          return { key: 'k', async [Symbol.asyncDispose]() { leaseDisposedOnFail = true } }
        },
      }
      if (name === 'skills') return {
        async list() { throw new Error('boom') },
      }
      return undefined
    },
  })
  let listFailCode = ''
  try { await new SessionSkillCatalog(ctxListFail).list({ sessionId: 's2' as any }, makeAbortSignal(false)) } catch (e: any) {
    listFailCode = e.code
  }
  emit(id, 2, 'skill_catalog_registry_errors', {
    noRegCode,
    listFailCode,
    leaseDisposedOnFail,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_list_metadata_truncate_and_summaries'
  const s0 = { blank: true, lastPromptAt: null }
  const sSame = applySessionListMetadata(s0, { type: 'assistant/message', time: 10 } as any)
  const sUser = applySessionListMetadata(s0, { type: 'user/message', time: 42, data: { source: { kind: 'user' } } } as any)
  const sTurn = applySessionListMetadata(sUser, { type: 'turn/start', time: 50 } as any)
  const sTurnSame = applySessionListMetadata(sTurn, { type: 'turn/start', time: 60 } as any)
  const emoji = String.fromCodePoint(0x1F600)
  emit(id, 1, 'metadata_and_truncate', {
    sameRefNoop: sSame === s0,
    sameRefTurn: sTurnSame === sTurn,
    userBlank: sUser.blank,
    userLpa: sUser.lastPromptAt,
    turnBlank: sTurn.blank,
    trunc0: truncateUnicodeCodePoints('abc', 0),
    truncEmoji: truncateUnicodeCodePoints(`a${emoji}b${emoji}c`, 3),
    truncAscii: truncateUnicodeCodePoints('hello', 10),
  })

  const regs: string[] = []
  let metaHandle: any
  const liveSess = { id: 'live-1', header: { id: 'live-1', createdAt: 10, cwd: '/w1' } }
  const coldRec = { header: { id: 'cold-1', createdAt: 100, cwd: '/w2', origin: 'subagent', parentSession: 'live-1' }, formatStatus: 'legacy' }
  const hiddenRec = { header: { id: 'hidden-1', createdAt: 999 } }
  const liveAgent = { session: liveSess, status: 'running' }
  const ctx = bindCtxProps(new Context(), {
    sessionProjections: {
      async register(def: any) {
        regs.push(def.key)
        const h = { stateOf: () => ({ blank: false, lastPromptAt: 250 }) }
        if (def.key === 'sessionListMetadata') metaHandle = h
        return h
      },
      summaryKeys: () => new Set(['title']),
      snapshot: () => ({ asOfSeq: 3, values: { title: 'LiveTitle' } }),
    },
    attachments: { imageLimits: { maxImageBytes: 10, maxImagesPerMessage: 1, maxMessageImageBytes: 10, maxImagePixels: 10, maxImageDimension: 10, mediaTypes: ['image/png'] } },
    sessions: { get: (sid: string) => (sid === 'live-1' ? liveSess : undefined) },
    agents: { get: (sid: string) => (sid === 'live-1' ? liveAgent : undefined) },
    sessionQuery: {
      async listSessions() {
        return [{ header: liveSess.header }, coldRec, hiddenRec]
      },
    },
    logger: { warn() {} },
    get(name: string) {
      if (name === 'sessionProjectionCache') return {
        cachedSnapshot: () => undefined,
        cachedPredecessorTitle: () => ({ asOfSeq: 1, values: { title: 'ColdTitle' } }),
      }
      return undefined
    },
  })
  const list = new ApiSessionList(ctx, 50)
  await list.initialize()
  const rows = await list.list(makeAbortSignal(false))
  emit(id, 2, 'list_initialize_and_summaries', {
    regs,
    ids: rows.map((r) => r.sessionId),
    updatedAts: rows.map((r) => r.updatedAt),
    running: rows.map((r) => r.running),
    projKinds: rows.map((r) => r.projections?.kind ?? null),
    hasMetaHandle: metaHandle !== undefined,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_list_search_auth_retry_and_errors'
  const ctxBad = bindCtxProps(new Context(), { get: () => undefined })
  const listBad = new ApiSessionList(ctxBad, 50)
  let emptyCode = ''
  try { await listBad.search('   ', makeAbortSignal(false)) } catch (e: any) { emptyCode = e.code }
  let nulCode = ''
  try { await listBad.search('a\0b', makeAbortSignal(false)) } catch (e: any) { nulCode = e.code }
  let longCode = ''
  try { await listBad.search('x'.repeat(501), makeAbortSignal(false)) } catch (e: any) { longCode = e.code }
  let missCode = ''
  try { await listBad.search('ok', makeAbortSignal(false)) } catch (e: any) { missCode = e.code }
  emit(id, 1, 'search_validation_and_missing', {
    emptyCode,
    nulCode,
    longCode,
    missCode,
  })

  let step = 0
  const seenLimits: number[] = []
  const ctxSearch = bindCtxProps(new Context(), {
    get(name: string) {
      if (name === 'sessionQuery') return {
        async listSessions() {
          return [
            { header: { id: 's1', cwd: '/w1' } },
            { header: { id: 's2', cwd: '/w2' } },
            { header: { id: 'no-cwd' } },
          ]
        },
        async searchSessions(req: any) {
          step += 1
          seenLimits.push(req.limit)
          if (step === 1) {
            throw new SessionQueryError('limit too large', 'SESSION_QUERY_INVALID_LIMIT')
          }
          if (step === 2) {
            return {
              items: [
                { header: { id: 's1' }, bestMatch: { sessionId: 's1', surface: 'current', type: 'user/message', snippet: 'first' } },
                { header: { id: 'no-cwd' }, bestMatch: { sessionId: 'no-cwd', surface: 'current', type: 'user/message', snippet: 'skip' } },
              ],
              nextCursor: 'c1',
            }
          }
          if (step === 3) {
            throw new SessionQueryError('stale', 'SESSION_QUERY_STALE_CURSOR')
          }
          return {
            items: [
              { header: { id: 's2' }, bestMatch: { sessionId: 's2', surface: 'current', type: 'assistant/message', snippet: 'final' } },
              { header: { id: 's2' }, bestMatch: { sessionId: 's2', surface: 'current', type: 'assistant/message', snippet: 'dup' } },
              { header: { id: 's1' }, bestMatch: { sessionId: 's1', surface: 'shadow', type: 'user/message', snippet: 'shadow' } },
            ],
          }
        },
      }
      return undefined
    },
  })
  const found = await new ApiSessionList(ctxSearch, 50).search('hello', makeAbortSignal(false))

  const ctxAbort = bindCtxProps(new Context(), {
    get(name: string) {
      if (name === 'sessionQuery') return {
        async listSessions() { throw new SessionQueryError('aborted', 'SESSION_QUERY_ABORTED') },
      }
      return undefined
    },
  })
  let abortCode = ''
  try { await new ApiSessionList(ctxAbort, 50).search('hello', makeAbortSignal(false)) } catch (e: any) {
    abortCode = e.code
  }
  emit(id, 2, 'search_retry_stale_and_abort', {
    seenLimits,
    items: found.items,
    hasMore: found.hasMore,
    abortCode,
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
