import assert from 'node:assert/strict'
import { Context } from '@deepseek-ai/cordis'
import LlmRuntime, {
  assertUsableApiKey,
  BlockAssembler,
  callConfigEquals,
  CONTEXT_SUMMARY_MAX_CHARS,
  createAssistantMessage,
  createUserMessage,
  HarnessError,
  INVALID_CREDENTIAL_CODE,
  isAgentLoopRequest,
  isHarnessError,
  LlmAdapter,
  LlmError,
  markAgentLoopRequest,
  normalizeApiKey,
  ProviderRequestId,
  ReasoningEffortId,
  resolveRetryPolicy,
  ToolCallId,
} from '@deepseek-ai/dsh-llm'
import type {
  GenerateOptions,
  LlmConfigurableProvider,
  LlmModelInfo,
  LlmResolvedModelInfo,
  StreamChunk,
} from '@deepseek-ai/dsh-llm'
import type { AttachmentId, FileAttachmentRef, ImageAttachmentRef } from '@deepseek-ai/dsh-attachment'

const rawStdoutLog = console.log.bind(console)

function trace(c: string, step: number, op: string, payload: Record<string, unknown>): void {
  rawStdoutLog(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string): void {
  rawStdoutLog(`CASE_PASS|${c}`)
}

function errCode(fn: () => unknown): string {
  try {
    fn()
  } catch (err) {
    return (err as { code?: string }).code ?? 'NO_CODE'
  }
  assert.fail('expected call to throw')
}

function errMsg(fn: () => unknown): string {
  try {
    fn()
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
  assert.fail('expected call to throw')
}

async function asyncErrCode(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn()
  } catch (err) {
    return (err as { code?: string }).code ?? 'NO_CODE'
  }
  assert.fail('expected promise to reject')
}

async function collect(stream: AsyncIterable<StreamChunk>): Promise<StreamChunk[]> {
  const out: StreamChunk[] = []
  for await (const chunk of stream) out.push(chunk)
  return out
}

const SCRIPT: StreamChunk[] = [
  { type: 'text-delta', index: 0, text: 'ok' },
  { type: 'finish', reason: { kind: 'stop' } },
]

class RecordingAdapter extends LlmAdapter {
  lastOptions: GenerateOptions | undefined
  constructor(private readonly script: StreamChunk[] = SCRIPT) {
    super()
  }
  async * stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    this.lastOptions = options
    for (const chunk of this.script) yield chunk
  }
}

class ThrowingAdapter extends LlmAdapter {
  constructor(
    private readonly failure: unknown,
    private readonly policy?: ReturnType<typeof resolveRetryPolicy>,
  ) {
    super()
  }
  override providerRetryPolicy(): ReturnType<typeof resolveRetryPolicy> | undefined {
    return this.policy
  }
  async * stream(_options: GenerateOptions): AsyncIterable<StreamChunk> {
    throw this.failure
  }
}

async function setup(): Promise<Context> {
  const ctx = new Context()
  await ctx.plugin(LlmRuntime)
  return ctx
}

function dirEntry(overrides: Partial<LlmConfigurableProvider> = {}): LlmConfigurableProvider {
  return {
    provider: 'openai',
    displayName: 'OpenAI',
    settingsNs: 'llm-pi-ai',
    settingsPath: ['providers', 'openai'],
    ...overrides,
  }
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_llm_error_api_key_and_barrel_reexports'
  const root = new Error('root cause')
  const err = new LlmError('boom', 'RATE_LIMIT', {
    cause: root,
    status: 429,
    providerRetryAfterMs: 1500,
    requestId: ProviderRequestId('req-1'),
    offloadImages: 2,
  })
  const custom = LlmError.fromFailure({ message: 'custom fail', code: 'CUSTOM_CODE', status: 502 }, { cause: root })
  trace(c, 1, 'llm_error_validation', {
    name: err.name,
    code: err.code,
    message: err.message,
    isHarness: err instanceof HarnessError && isHarnessError(err),
    isLlm: err instanceof LlmError,
    hasCause: err.cause === root,
    failureFrozen: Object.isFrozen(err.failure),
    failureKeys: Object.keys(err.failure).sort(),
    customCode: custom.code,
    customHasCause: custom.cause === root,
    badStatusHasWord: errMsg(() => new LlmError('busy', 'RATE_LIMIT', { status: 42 })).includes('status'),
    badRetryHasWord: errMsg(() => new LlmError('busy', 'RATE_LIMIT', { providerRetryAfterMs: Number.NaN })).includes('providerRetryAfterMs'),
    badReqEmptyHasWord: errMsg(() => new LlmError('busy', 'RATE_LIMIT', { requestId: ProviderRequestId('') })).includes('requestId'),
    badMsgHasWord: errMsg(() => new LlmError(1 as never, 'RATE_LIMIT')).includes('message'),
    badCodeHasWord: errMsg(() => new LlmError('busy', 1 as never)).includes('code'),
    badReqTypeHasWord: errMsg(() => new LlmError('busy', 'RATE_LIMIT', { requestId: 1 as never })).includes('requestId'),
  })

  const okKey = assertUsableApiKey('  sk-abc  ', 'llm-deepseek', 'DEEPSEEK_API_KEY')
  const blankMsg = errMsg(() => assertUsableApiKey('   ', 'llm-deepseek', 'DEEPSEEK_API_KEY'))
  const illegalErr = (() => {
    try {
      assertUsableApiKey('sk-\u{1F600}supersecret', 'llm-pi-ai', 'ACME_API_KEY')
      assert.fail('expected throw')
    } catch (e) {
      return e as { code: string; message: string }
    }
  })()
  const reqObj = { provider: 'p', model: 'm', messages: [] }
  const marked = markAgentLoopRequest(reqObj)
  const rp = resolveRetryPolicy(undefined, 'test')
  const asm = new BlockAssembler()
  asm.push({ type: 'text-delta', index: 0, text: 'hi' })
  trace(c, 2, 'api_key_and_reexports', {
    okKey,
    credCode: INVALID_CREDENTIAL_CODE,
    blankHasPkg: blankMsg.includes('llm-deepseek: the API key resolved from DEEPSEEK_API_KEY is blank'),
    illegalCode: illegalErr.code,
    illegalHasPkg: illegalErr.message.includes('llm-pi-ai'),
    illegalHasRef: illegalErr.message.includes('ACME_API_KEY'),
    illegalNoSecret: !illegalErr.message.includes('supersecret'),
    normOk: normalizeApiKey('!~').ok,
    eqSame: callConfigEquals({ provider: 'p', model: 'm', stop: ['a'] }, { provider: 'p', model: 'm', stop: ['a'] }),
    loopMarked: isAgentLoopRequest(marked),
    rpMode: rp.mode,
    rpMax: rp.mode === 'normal' ? rp.maxRetries : -1,
    asmBlocks: asm.blocks().length,
    ctxSummaryMax: CONTEXT_SUMMARY_MAX_CHARS,
  })
  casePass(c)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_topology_adapters_directory_and_discovery'
  const ctx = await setup()
  const observed: string[][] = []
  const warnings: string[] = []
  let laterCalls = 0
  const origWarn = ctx.logger.warn.bind(ctx.logger)
  ctx.logger.warn = ((msg: unknown) => {
    warnings.push(typeof msg === 'string' ? msg : (msg instanceof Error ? msg.message : String(msg)))
    return undefined
  }) as typeof ctx.logger.warn
  ctx.on('llm/adapters-updated', () => {
    observed.push(ctx.llm.listProviders().map(p => p.id))
  })
  const h1 = ctx.llm.registerAdapter(['a', 'b'], new RecordingAdapter())
  const dupCode = errCode(() => ctx.llm.registerAdapter(['b', 'c'], new RecordingAdapter()))
  const emptyCode = errCode(() => ctx.llm.registerAdapter([], new RecordingAdapter()))
  const badMetaCode = errCode(() => ctx.llm.registerAdapter(['bad'], new class extends RecordingAdapter {
    override providerInfo() { return { id: 'wrong', name: 'Bad' } }
  }()))
  ctx.on('llm/adapters-updated', () => { throw new Error('broken observer') })
  ctx.on('llm/adapters-updated', (): unknown => Promise.reject(new Error('async observer')))
  ctx.on('llm/adapters-updated', () => { laterCalls += 1 })
  h1.replace(['a'])
  h1.replace([])
  const liveEmptyLen = ctx.llm.listProviders().length
  h1()
  const disposedReplaceCode = errCode(() => h1.replace(['a']))
  await new Promise(resolve => setTimeout(resolve, 10))
  ctx.logger.warn = origWarn
  trace(c, 1, 'adapters_and_topology_events', {
    observed,
    dupCode,
    emptyCode,
    badMetaCode,
    laterCalls,
    warnCount: warnings.filter(w => w === 'llm: an llm/adapters-updated listener failed').length,
    liveEmptyLen,
    disposedReplaceCode,
  })

  const ctx2 = await setup()
  const env = ['OPENAI_API_KEY']
  const baseURLEnv = ['ENDPOINT']
  const srcEntry = dirEntry({ defaultBaseURL: 'https://api.openai.com/v1', baseURLEnv, nativeAuth: { env, oauth: false } })
  const dirHandle = ctx2.llm.registerConfigurableProviders([srcEntry])
  ctx2.llm.registerConfigurableProviders([dirEntry({ provider: 'other' })])
  srcEntry.displayName = 'mutated'
  env.push('mutated')
  baseURLEnv.push('mutated')
  const listed1 = ctx2.llm.listConfigurableProviders()
  ;(listed1[0]!.nativeAuth!.env as string[]).push('mutated')
  const dirDupCode = errCode(() => dirHandle.replace([dirEntry({ provider: 'other' })]))
  dirHandle.replace([dirEntry({ displayName: 'Renamed' })])
  const afterReplace = ctx2.llm.listConfigurableProviders().map(d => `${d.provider}:${d.displayName}`)
  dirHandle.replace([])
  const afterEmpty = ctx2.llm.listConfigurableProviders().length
  dirHandle()
  const dirDisposedCode = errCode(() => dirHandle.replace([dirEntry()]))

  let discCall = 0
  const dispDisc = ctx2.llm.registerModelDiscovery('llm-example', async (req, signal) => {
    discCall += 1
    if (discCall === 1) {
      return [
        { id: 'keep', name: 'Keep', contextWindow: 1024, maxTokens: 256, inputModalities: ['text', 'image'] as const },
        { id: '' },
        { id: 'keep' },
        { id: 'bare' },
      ]
    }
    if (discCall === 2) {
      assert.ok(signal !== undefined)
      throw new Error('endpoint offline')
    }
    throw 'provider refused'
  })
  const discOk = await ctx2.llm.discoverModels('llm-example', { baseURL: 'https://gateway.example/v1' })
  const discAbsentCode = await asyncErrCode(() => ctx2.llm.discoverModels('absent', { baseURL: 'https://x' }))
  const discEmptyCode = await asyncErrCode(() => ctx2.llm.discoverModels('llm-example', {}))
  const sig = new AbortController().signal
  const remErr1 = await (async () => {
    try {
      await ctx2.llm.remoteDiscoverModels('llm-example', { baseURL: 'https://gw' }, sig)
      assert.fail('expected reject')
    } catch (e) {
      return e as { code: string; message: string; details: Record<string, unknown> }
    }
  })()
  const remErr2 = await (async () => {
    try {
      await ctx2.llm.remoteDiscoverModels('llm-example', { provider: 'known' }, sig)
      assert.fail('expected reject')
    } catch (e) {
      return e as { code: string; message: string; details: Record<string, unknown> }
    }
  })()
  dispDisc()
  const discAfterDispose = await asyncErrCode(() => ctx2.llm.discoverModels('llm-example', { baseURL: 'https://gw' }))

  const pricingObj = { priceImages: () => [] }
  ctx2.llm.registerAdapter(['priced'], new class extends RecordingAdapter {
    override imageRequestPricing(p: string, m: string) { return p === 'priced' && m === 'vision' ? pricingObj : undefined }
    override imageRequestTarget() { return { width: 320, height: 240, maxBytes: 100 } }
  }())
  ctx2.llm.registerAdapter(['plain'], new RecordingAdapter())
  const imgRef: ImageAttachmentRef = {
    attachmentId: 'sha256:0123456789abcdef' as AttachmentId,
    mediaType: 'image/png',
    bytes: 200,
    width: 640,
    height: 480,
  }
  trace(c, 2, 'directory_discovery_and_pricing', {
    detachedName: ctx2.llm.listConfigurableProviders().length,
    listedEnv: listed1[0]!.nativeAuth!.env.slice(0, 1),
    dirDupCode,
    afterReplace,
    afterEmpty,
    dirDisposedCode,
    discIds: discOk.map(m => m.id),
    discFirstMods: discOk[0]!.inputModalities,
    discAbsentCode,
    discEmptyCode,
    rem1Code: remErr1.code,
    rem1Msg: remErr1.message,
    rem1HasBase: remErr1.details.baseURL === 'https://gw',
    rem2Msg: remErr2.message,
    rem2HasBase: 'baseURL' in remErr2.details,
    discAfterDispose,
    pricingHit: ctx2.llm.imageRequestPricing('priced', 'vision') === pricingObj,
    pricingMiss: ctx2.llm.imageRequestPricing('missing', 'vision') === undefined,
    targetResized: ctx2.llm.imageRequestTarget('priced', 'vision', imgRef),
    targetDefault: ctx2.llm.imageRequestTarget('plain', 'vision', imgRef),
  })
  casePass(c)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_catalog_model_resolution_and_prepare_call'
  const ctx = await setup()
  const rawMods = ['text', 'image'] as ('text' | 'image')[]
  const rawBadgeText = { key: 'badge.new' }
  const models: LlmModelInfo[] = [{
    provider: 'cat',
    id: 'm1',
    name: 'Model 1',
    inputModalities: rawMods,
    badge: { text: rawBadgeText as never, tone: 'info' },
  }]
  ctx.llm.registerAdapter(['cat'], new class extends RecordingAdapter {
    override listModels() { return Promise.resolve(models) }
    override resolveModel(provider: string, model: string): Promise<LlmResolvedModelInfo> {
      if (model === 'bad-ctx') return Promise.resolve({ provider, id: model, name: 'X', context: { contextWindow: 0 } })
      if (model === 'bad-spu') return Promise.resolve({ provider, id: model, name: 'X', systemPromptUpdate: 'leading' as never })
      if (model === 'bad-tu') return Promise.resolve({ provider, id: model, name: 'X', toolUpdate: 'other' as never })
      if (model === 'bad-mt') return Promise.resolve({ provider, id: model, name: 'X', defaultMaxTokens: -1 })
      if (model === 'bad-re') return Promise.resolve({ provider, id: model, name: 'X', reasoning: { efforts: [] } })
      return Promise.resolve({
        provider,
        id: model,
        name: 'Full',
        inputModalities: ['text', 'image'],
        context: { contextWindow: 4096 },
        defaultMaxTokens: 1024,
        systemPromptUpdate: 'in-history',
        toolUpdate: 'addition-only',
        reasoning: {
          efforts: [{ id: ReasoningEffortId('low'), name: 'Low' }, { id: ReasoningEffortId('high'), name: 'High' }],
          defaultEffort: ReasoningEffortId('high'),
        },
      })
    }
  }())
  ctx.llm.registerAdapter(['dup'], new class extends RecordingAdapter {
    override listModels() {
      return Promise.resolve([
        { provider: 'dup', id: 'x', name: 'X' },
        { provider: 'dup', id: 'x', name: 'X2' },
      ])
    }
  }())
  const catModels = await ctx.llm.listModels('cat')
  rawMods.push('audio' as never)
  rawBadgeText.key = 'mutated'
  const dupCatCode = await asyncErrCode(() => ctx.llm.listModels('dup'))
  const info = await ctx.llm.resolveModelInfo('cat', 'm1')
  const badCtx = await asyncErrCode(() => ctx.llm.resolveModelInfo('cat', 'bad-ctx'))
  const badSpu = await asyncErrCode(() => ctx.llm.resolveModelInfo('cat', 'bad-spu'))
  const badTu = await asyncErrCode(() => ctx.llm.resolveModelInfo('cat', 'bad-tu'))
  const badMt = await asyncErrCode(() => ctx.llm.resolveModelInfo('cat', 'bad-mt'))
  const badRe = await asyncErrCode(() => ctx.llm.resolveModelInfo('cat', 'bad-re'))
  const resolvedCfg = await ctx.llm.resolveCallConfig({ provider: 'cat', model: 'm1' })
  const badEff = await asyncErrCode(() => ctx.llm.resolveCallConfig({ provider: 'cat', model: 'm1', reasoningEffort: ReasoningEffortId('ultra') }))
  trace(c, 1, 'catalog_and_resolve_model', {
    catModsLen: catModels[0]!.inputModalities?.length,
    badgeKey: (catModels[0]!.badge?.text as unknown as { key: string }).key,
    dupCatCode,
    infoCw: info.context?.contextWindow,
    infoSpu: info.systemPromptUpdate,
    infoTu: info.toolUpdate,
    badCodes: [badCtx, badSpu, badTu, badMt, badRe],
    resolvedMaxTokens: resolvedCfg.maxTokens,
    resolvedEffort: resolvedCfg.reasoningEffort,
    badEff,
  })

  const ctx2 = await setup()
  const oldPolicy = resolveRetryPolicy({ mode: 'always' }, 'old')
  const newPolicy = resolveRetryPolicy({ mode: 'normal', maxRetries: 0 }, 'new')
  const oldErr = new LlmError('old route failed', 'AUTH')
  const dispOld = ctx2.llm.registerAdapter(['route'], new class extends ThrowingAdapter {
    override resolveModel(provider: string, model: string): Promise<LlmResolvedModelInfo> {
      return Promise.resolve({
        provider,
        id: model,
        name: 'Pinned',
        defaultMaxTokens: 512,
        reasoning: { efforts: [{ id: ReasoningEffortId('low'), name: 'Low' }], defaultEffort: ReasoningEffortId('low') },
      })
    }
  }(oldErr, oldPolicy))
  let cfgCalls = 0
  let sawFrozen = false
  const prepared = await ctx2.llm.prepareCall(
    { provider: 'route', model: 'm', temperature: 0.2, stop: ['END'] },
    undefined,
    (controls, model) => {
      cfgCalls += 1
      sawFrozen = Object.isFrozen(controls) && Object.isFrozen(model)
      return { ...controls, provider: 'hijack', model: 'hijack' } as never
    },
  )
  dispOld()
  ctx2.llm.registerAdapter(['route'], new ThrowingAdapter(new Error('new route'), newPolicy))
  const driftCode = errCode(() => prepared.stream({ ...prepared.config, maxTokens: 999, messages: [] }))
  const pinnedChunks = await collect(prepared.stream({ ...prepared.config, messages: [] }))
  const reuseCode = errCode(() => prepared.stream({ ...prepared.config, messages: [] }))
  const ac = new AbortController()
  ac.abort(new Error('pre-aborted'))
  const preAbortErr = await asyncErrCode(() => ctx2.llm.prepareCall({ provider: 'route', model: 'm' }, ac.signal, () => {
    cfgCalls += 10
    return {}
  }))
  const pinnedFinish = pinnedChunks.at(-1)
  trace(c, 2, 'prepare_call_and_pinning', {
    cfgCalls,
    sawFrozen,
    pinnedProvider: prepared.config.provider,
    pinnedModel: prepared.config.model,
    defaultedMax: prepared.config.maxTokens,
    defaultedEffort: prepared.config.reasoningEffort,
    defaultsKeys: Object.keys(prepared.adapterDefaults).sort(),
    oldMode: prepared.retryPolicy.mode,
    newMode: ctx2.llm.providerRetryPolicy('route').mode,
    driftCode,
    reuseCode,
    pinnedFinishCode: pinnedFinish?.type === 'finish' && pinnedFinish.reason.kind === 'error' ? pinnedFinish.reason.failure.code : '',
    preAbortSkippedCfg: cfgCalls === 1,
    preAbortNoCode: preAbortErr === 'NO_CODE',
  })
  casePass(c)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_stream_waterfall_projections_replay_and_errors'
  const ctx = await setup()
  ctx.provide('attachments', { fileHostPath: () => '/host/notes.txt' } as never)
  ctx.provide('fs', { processPathFromHostPath: () => '/sandbox/notes.txt' } as never)
  const sameAdapter = new RecordingAdapter(SCRIPT)
  const otherAdapter = new RecordingAdapter(SCRIPT)
  ctx.llm.registerAdapter(['hist', 'same'], sameAdapter)
  ctx.llm.registerAdapter(['other'], new class extends RecordingAdapter {
    override resolveModel(provider: string, model: string): Promise<LlmResolvedModelInfo> {
      return Promise.resolve({ provider, id: model, name: 'TextOnly', inputModalities: ['text'] })
    }
  }())
  ctx.llm.registerAdapter(['other2'], otherAdapter)
  ctx.on('llm/stream', (options, next) => {
    if (options.provider === 'initial') options.provider = 'same'
    return next()
  })
  const fileRef: FileAttachmentRef = {
    attachmentId: 'sha256:file1234' as AttachmentId,
    mediaType: 'text/plain',
    bytes: 12,
    name: 'notes.txt',
  }
  const imgRef: ImageAttachmentRef = {
    attachmentId: 'sha256:img1234' as AttachmentId,
    mediaType: 'image/png',
    bytes: 100,
    width: 10,
    height: 10,
  }
  const astWithReplay = createAssistantMessage({
    content: [{ type: 'text', text: 'old' }],
    source: { provider: 'hist', model: 'm0', replayState: { secret: 1 } },
  })
  await collect(ctx.llm.stream({
    provider: 'initial',
    model: 'm1',
    messages: [astWithReplay, createUserMessage({ content: [{ type: 'file', attachment: fileRef }], source: { kind: 'user' } })],
  }))
  const frozenReq = Object.freeze({
    provider: 'other2',
    model: 'm2',
    messages: [astWithReplay],
  })
  await collect(ctx.llm.stream(frozenReq))
  await collect(ctx.llm.stream({
    provider: 'other',
    model: 'm3',
    messages: [createUserMessage({ content: [{ type: 'image', attachment: imgRef }], source: { kind: 'user' } })],
  }))
  const sameSrc = sameAdapter.lastOptions?.messages[0]
  const strippedSrc = otherAdapter.lastOptions?.messages[0]
  const projectedFile = sameAdapter.lastOptions?.messages[1]?.content[0]
  trace(c, 1, 'waterfall_file_and_image_projections', {
    routedProvider: sameAdapter.lastOptions?.provider,
    sameKeptReplay: sameSrc?.role === 'assistant' && sameSrc.source.replayState !== undefined,
    otherStrippedReplay: strippedSrc?.role === 'assistant' && strippedSrc.source.replayState === undefined,
    otherKeptProv: strippedSrc?.role === 'assistant' ? strippedSrc.source.provider : '',
    frozenPreserved: Object.isFrozen(otherAdapter.lastOptions),
    origStillHasReplay: astWithReplay.source.replayState !== undefined,
    fileHasSandboxPath: projectedFile?.type === 'text' && projectedFile.text.includes('"/sandbox/notes.txt"'),
    fileReqHasPath: ctx.llm.fileRequestText(fileRef).includes('"/sandbox/notes.txt"'),
  })

  const ctx2 = await setup()
  const missingChunks = await collect(ctx2.llm.stream({ provider: 'nope', model: 'm', messages: [] }))
  const ac = new AbortController()
  ac.abort('cancelled')
  ctx2.llm.registerAdapter(['fail'], new ThrowingAdapter(new Error('stopped')))
  const abortChunks = await collect(ctx2.llm.stream({ provider: 'fail', model: 'm', messages: [], signal: ac.signal }))
  const cleanupErr = new Error('cleanup failed')
  let cleanupCalls = 0
  ctx2.llm.registerAdapter(['cleanup'], new class extends LlmAdapter {
    stream(): AsyncIterable<StreamChunk> {
      return {
        [Symbol.asyncIterator](): AsyncIterator<StreamChunk> {
          return {
            next: () => Promise.resolve({ done: false, value: SCRIPT[0]! }),
            return: () => {
              cleanupCalls += 1
              return Promise.reject(cleanupErr)
            },
          }
        },
      }
    }
  }())
  const caughtCleanup = await (async () => {
    try {
      for await (const _chunk of ctx2.llm.stream({ provider: 'cleanup', model: 'm', messages: [] })) break
      return false
    } catch (e) {
      return e === cleanupErr
    }
  })()
  ctx2.llm.registerAdapter(['noret'], new class extends LlmAdapter {
    stream(): AsyncIterable<StreamChunk> {
      return {
        [Symbol.asyncIterator](): AsyncIterator<StreamChunk> {
          return { next: () => Promise.resolve({ done: false, value: SCRIPT[0]! }) }
        },
      }
    }
  }())
  let brokeNoRet = false
  for await (const _chunk of ctx2.llm.stream({ provider: 'noret', model: 'm', messages: [] })) {
    brokeNoRet = true
    break
  }
  const mf = missingChunks.at(-1)
  const af = abortChunks.at(-1)
  trace(c, 2, 'failure_normalization_and_cleanup', {
    missingKind: mf?.type === 'finish' ? mf.reason.kind : '',
    missingCode: mf?.type === 'finish' && mf.reason.kind === 'error' ? mf.reason.failure.code : '',
    abortKind: af?.type === 'finish' ? af.reason.kind : '',
    abortMsg: af?.type === 'finish' && af.reason.kind === 'aborted' ? af.reason.failure.message : '',
    cleanupCalls,
    caughtCleanup,
    brokeNoRet,
    toolCallIdOk: ToolCallId('tc-1') === 'tc-1',
  })
  casePass(c)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  rawStdoutLog('ALL_SPEC_PASS|4')
}

await main()
