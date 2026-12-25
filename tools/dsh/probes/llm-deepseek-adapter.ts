import type { AnonymousUserId } from './rc/packages/identity/anonymous-user-id/src/index.ts'
import { Context } from './rc/vendor/cordis/src/index.ts'
import LlmRuntime, { LlmError, ToolCallId } from './rc/packages/llm/llm/src/index.ts'
import {
  DEFAULT_MAX_TOKENS,
  DeepSeekAdapter,
  DeepSeekFileId,
  ModelListingCache,
  PUBLIC_BASE_URL,
  createModelListingCache,
  registerDeepSeekProvider,
  resolveAdapterOptions,
  resolveListedCatalog,
} from './rc/packages/llm/llm-deepseek/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function makeSseBody(events: string[]): ReadableStream<Uint8Array> {
  const enc = new TextEncoder()
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const e of events) controller.enqueue(enc.encode(e))
      controller.close()
    },
  })
}

async function drain(iter: AsyncIterable<any>): Promise<any[]> {
  const out: any[] = []
  for await (const chunk of iter) out.push(chunk)
  return out
}

async function case1(): Promise<void> {
  const id = 'case_1_v01_adapter_metadata_and_prepare_call'
  let current = resolveAdapterOptions({
    baseURL: 'https://api.example/anthropic',
    maxTokens: 12,
    models: [{ id: 'ds-vision', name: 'DS Vision', inputModalities: ['text', 'image'] }],
  })
  const signals: Array<AbortSignal | undefined> = []
  const adapter = new DeepSeekAdapter({
    providerName: 'CustomDS',
    options: () => current,
    resolveAuth: async () => ({ headers: { 'x-api-key': 'k1' } }),
    resolveUserId: () => '00000000-0000-4000-8000-000000000001' as AnonymousUserId,
    prepareExtensions: async () => ({ fields: {}, accept: async () => {} }),
    discoverModels: async (prov) => [{ provider: prov, id: 'ds-vision', name: 'DS Vision', inputModalities: ['text', 'image'] }],
    connect: async (sig) => {
      signals.push(sig)
      return current
    },
    admit: (_conn, model) => {
      if (model === 'blocked') throw new LlmError('blocked by fixture', 'CLIENT_UPGRADE_REQUIRED')
    },
  })
  const defaultInfo = new DeepSeekAdapter({
    options: () => current,
    resolveAuth: async () => ({ headers: {} }),
    resolveUserId: () => 'u1' as AnonymousUserId,
    prepareExtensions: async () => ({ fields: {}, accept: async () => {} }),
  })
  const pi = adapter.providerInfo('ds')
  const piDef = defaultInfo.providerInfo('ds')
  const listed = await adapter.listModels('ds')
  const listedDef = await defaultInfo.listModels('ds')
  const targetOk = adapter.imageRequestTarget('ds', 'ds-vision', {
    attachmentId: 'att-1' as any,
    mimeType: 'image/png',
    width: 100,
    height: 100,
    bytes: 100,
  } as any)
  let unknownCode = ''
  try {
    adapter.imageRequestTarget('ds', 'no-such-model', {
      attachmentId: 'att-1' as any,
      mimeType: 'image/png',
      width: 100,
      height: 100,
      bytes: 100,
    } as any)
  } catch (e: any) {
    unknownCode = e.code
  }
  const pricing = adapter.imageRequestPricing('ds', 'ds-vision')
  const ac = new AbortController()
  const resolved = await adapter.resolveModel('ds', 'ds-vision', ac.signal)
  emit(id, 1, 'metadata_and_resolve', {
    pi_name: pi.name,
    pi_def_name: piDef.name,
    has_retry_policy: adapter.providerRetryPolicy('ds') !== undefined,
    listed_count: listed.length,
    listed_def_count: listedDef.length,
    target_w: targetOk.width,
    unknown_code: unknownCode,
    has_pricing: typeof pricing.priceImages === 'function',
    resolved_max: resolved.defaultMaxTokens,
    signal_forwarded: signals[0] === ac.signal,
  })

  const prepared = await adapter.prepareCall('ds', 'ds-vision', ac.signal)
  current = resolveAdapterOptions({
    baseURL: 'https://api.example/anthropic',
    maxTokens: 24,
    models: [{ id: 'ds-vision', name: 'DS Vision', inputModalities: ['text', 'image'] }],
  })
  const afterResolved = await adapter.resolveModel('ds', 'ds-vision')
  let prepBlockCode = ''
  try {
    await adapter.prepareCall('ds', 'blocked')
  } catch (e: any) {
    prepBlockCode = e.code
  }
  let streamSyncBlockCode = ''
  try {
    adapter.stream({ provider: 'ds', model: 'blocked', messages: [] })
  } catch (e: any) {
    streamSyncBlockCode = e.code
  }
  emit(id, 2, 'prepare_snapshot_and_admit', {
    prepared_max: prepared.model.defaultMaxTokens,
    after_max: afterResolved.defaultMaxTokens,
    prep_block_code: prepBlockCode,
    stream_sync_block_code: streamSyncBlockCode,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_adapter_stream_headers_betas_and_errors'
  const origFetch = globalThis.fetch
  const seen: { url: string; headers: Record<string, string>; body: any }[] = []
  let acceptCalls = 0
  let mode: 'ok' | 'err429' | 'empty' = 'ok'
  let authErrMode: 'none' | 'map' | 'throw' = 'none'
  const conn = resolveAdapterOptions({ baseURL: 'https://api.example/anthropic', maxTokens: 128 })
  const adapter = new DeepSeekAdapter({
    options: () => conn,
    resolveAuth: async () => ({
      headers: { 'x-api-key': 'sk-test' },
      ...(authErrMode === 'none'
        ? {}
        : {
            onRequestError: async () => {
              if (authErrMode === 'throw') throw new Error('cred update failed')
              return new LlmError('remapped auth', 'AUTH_REMAPPED')
            },
          }),
    }),
    resolveUserId: () => '00000000-0000-4000-8000-000000000001' as AnonymousUserId,
    prepareExtensions: async () => ({
      fields: { extra_flag: true },
      accept: async () => { acceptCalls += 1 },
    }),
  })
  try {
    globalThis.fetch = (async (url: string, init: any) => {
      const hdrs = init.headers as Record<string, string>
      seen.push({ url: String(url), headers: hdrs, body: JSON.parse(String(init.body)) })
      if (mode === 'err429') {
        return {
          ok: false,
          status: 429,
          headers: new Headers({ 'retry-after': '2.5', 'request-id': 'req-123' }),
          text: async () => JSON.stringify({ error: { type: 'rate_limit_error', message: 'slow down' } }),
        } as Response
      }
      if (mode === 'empty') {
        return { ok: true, status: 200, body: null } as unknown as Response
      }
      return {
        ok: true,
        status: 200,
        body: makeSseBody([
          'event: message_start\ndata: {"type":"message_start","message":{"id":"m1","role":"assistant","content":[],"model":"ds-chat","usage":{"input_tokens":5,"output_tokens":0}}}\n\n',
          'event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}\n\n',
          'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"hi"}}\n\n',
          'event: content_block_stop\ndata: {"type":"content_block_stop","index":0}\n\n',
          'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":1}}\n\n',
          'event: message_stop\ndata: {"type":"message_stop"}\n\n',
        ]),
      } as unknown as Response
    }) as typeof fetch

    const chunks = await drain(adapter.stream({
      provider: 'ds',
      model: 'ds-chat',
      sessionId: 'sess-9' as any,
      purpose: 'compaction',
      messages: [
        { role: 'user', content: [{ type: 'text', text: 'hello' }] },
        { role: 'developer', content: [{ type: 'tool-addition', toolName: 't1' }] } as any,
      ],
    }))
    const textDeltas = chunks.filter(c => c.type === 'text-delta').map(c => c.text).join('')
    const h = seen[0]!.headers
    emit(id, 1, 'stream_headers_betas_and_sse', {
      url: seen[0]!.url,
      ver: h['anthropic-version'],
      api_key: h['x-api-key'],
      uid: h['x-deepseek-harness-user-id'],
      sid: h['x-deepseek-harness-session-id'],
      compact: h['x-deepseek-harness-compact'],
      beta: h['anthropic-beta'] ?? '',
      extra_flag: seen[0]!.body.extra_flag,
      accept_calls: acceptCalls,
      text: textDeltas,
    })

    mode = 'err429'
    let e429Code = ''; let e429Status = 0; let e429Retry = 0; let e429Req = ''
    try {
      await drain(adapter.stream({ provider: 'ds', model: 'ds-chat', messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }] }))
    } catch (e: any) {
      e429Code = e.code
      e429Status = e.failure.status
      e429Retry = e.failure.providerRetryAfterMs
      e429Req = e.failure.requestId
    }
    authErrMode = 'map'
    let mapCode = ''
    try {
      await drain(adapter.stream({ provider: 'ds', model: 'ds-chat', messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }] }))
    } catch (e: any) {
      mapCode = e.code
    }
    authErrMode = 'throw'
    let throwCode = ''
    try {
      await drain(adapter.stream({ provider: 'ds', model: 'ds-chat', messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }] }))
    } catch (e: any) {
      throwCode = e.code
    }
    authErrMode = 'none'
    mode = 'empty'
    let emptyCode = ''
    try {
      await drain(adapter.stream({ provider: 'ds', model: 'ds-chat', messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }] }))
    } catch (e: any) {
      emptyCode = e.code
    }
    emit(id, 2, 'http_error_auth_map_and_empty', {
      e429_code: e429Code,
      e429_status: e429Status,
      e429_retry: e429Retry,
      e429_req: e429Req,
      map_code: mapCode,
      throw_code: throwCode,
      empty_code: emptyCode,
    })
  } finally {
    globalThis.fetch = origFetch
  }
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_adapter_abort_idle_timeout_and_transport'
  const origFetch = globalThis.fetch
  const conn = resolveAdapterOptions({ baseURL: 'https://api.example/anthropic', streamIdleTimeoutMs: 25 })
  const adapter = new DeepSeekAdapter({
    options: () => conn,
    resolveAuth: async () => ({ headers: {} }),
    resolveUserId: () => '00000000-0000-4000-8000-000000000001' as AnonymousUserId,
    prepareExtensions: async () => ({ fields: {}, accept: async () => {} }),
  })
  try {
    const ac = new AbortController()
    ac.abort(new Error('caller cancelled'))
    let abortCode = ''
    try {
      await drain(adapter.stream({ provider: 'ds', model: 'ds-chat', signal: ac.signal, messages: [] }))
    } catch (e: any) {
      abortCode = e.code
    }
    globalThis.fetch = (async () => {
      throw new Error('socket hang up')
    }) as typeof fetch
    let transportCode = ''
    try {
      await drain(adapter.stream({ provider: 'ds', model: 'ds-chat', messages: [] }))
    } catch (e: any) {
      transportCode = e.code
    }
    emit(id, 1, 'abort_and_transport', {
      abort_code: abortCode,
      transport_code: transportCode,
    })

    globalThis.fetch = (async () => new Promise<Response>(() => {})) as typeof fetch
    let timeoutCode = ''
    try {
      await drain(adapter.stream({ provider: 'ds', model: 'ds-chat', messages: [] }))
    } catch (e: any) {
      timeoutCode = e.code
    }
    emit(id, 2, 'idle_timeout', {
      timeout_code: timeoutCode,
    })
  } finally {
    globalThis.fetch = origFetch
  }
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_host_wiring_dedup_and_barrel'
  const origFetch = globalThis.fetch
  const warnings: string[] = []
  let retryPolicy = resolveAdapterOptions({}).retryPolicy
  let throwOnOpts = false
  let replaceCount = 0
  let modelUpdatedCount = 0
  let effectDisposed = 0
  let registeredAdapter: any = undefined
  const listeners = new Map<string, Array<() => void>>()
  const ctx: any = {
    fiber: { id: 'f1' },
    logger: {
      warn: (msg: any) => { warnings.push(String(msg)) },
    },
    llm: {
      registerAdapter: (_provs: string[], adapter: any) => {
        registeredAdapter = adapter
        return { replace: () => { replaceCount += 1 } }
      },
    },
    inject: () => {},
    get: () => undefined,
    on: (ev: string, fn: () => void) => {
      const list = listeners.get(ev) ?? []
      list.push(fn)
      listeners.set(ev, list)
    },
    emit: (ev: string) => {
      if (ev === 'llm/models-updated') modelUpdatedCount += 1
    },
    effect: (fn: () => () => void) => {
      const cleanup = fn()
      effectDisposed += 0
      ctx._cleanups = ctx._cleanups ?? []
      ctx._cleanups.push(() => { effectDisposed += 1; return cleanup() })
    },
  }
  try {
    globalThis.fetch = (async () => ({
      ok: true,
      status: 200,
      body: makeSseBody([
        'event: message_start\ndata: {"type":"message_start","message":{"id":"m1","role":"assistant","content":[],"model":"ds-chat","usage":{"input_tokens":1,"output_tokens":0}}}\n\n',
        'event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}\n\n',
        'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"ok"}}\n\n',
        'event: content_block_stop\ndata: {"type":"content_block_stop","index":0}\n\n',
        'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":1}}\n\n',
        'event: message_stop\ndata: {"type":"message_stop"}\n\n',
      ]),
    } as unknown as Response)) as typeof fetch

    registerDeepSeekProvider(ctx as Context, 'ds-host', {
      options: () => {
        if (throwOnOpts) throw new Error('bad config')
        return { ...resolveAdapterOptions({}), retryPolicy }
      },
      resolveAuth: async () => ({ headers: {} }),
    })
    const replayMsg = {
      role: 'assistant',
      content: [{ type: 'text', text: 'prev' }],
      source: {
        kind: 'model',
        model: 'ds-chat',
        replayState: {
          response: { kind: 'deepseek-messages', version: 99, model: 'ds-chat' },
          blocks: [],
        },
      },
    }
    await drain(registeredAdapter.stream({ provider: 'ds-host', model: 'ds-chat', messages: [replayMsg] }))
    await drain(registeredAdapter.stream({ provider: 'ds-host', model: 'ds-chat', messages: [replayMsg] }))
    const afterSame = warnings.length
    await drain(registeredAdapter.stream({ provider: 'ds-host', model: 'ds-other', messages: [replayMsg] }))
    const afterOther = warnings.length
    for (const fn of listeners.get('loader/volatile-update') ?? []) fn()
    const repSame = replaceCount
    retryPolicy = { ...retryPolicy, maxRetries: 1 } as any
    for (const fn of listeners.get('loader/volatile-update') ?? []) fn()
    const repChanged = replaceCount
    throwOnOpts = true
    for (const fn of listeners.get('loader/volatile-update') ?? []) fn()
    emit(id, 1, 'host_register_dedup_and_volatile', {
      has_adapter: registeredAdapter !== undefined,
      warn_same: afterSame,
      warn_other: afterOther,
      rep_same: repSame,
      rep_changed: repChanged,
      warn_after_throw: warnings.length,
    })

    const cache = createModelListingCache(ctx as Context, 'ds-plugin', 'ds-host', {
      settings: () => ({ url: 'https://api.example/models', timeoutMs: 1000, maxAgeMs: 0 }),
      credential: async () => 'sk-1',
      load: async () => ({ entries: [{ id: 'm1', requirement: { kind: 'none' as const }, capabilities: { usable: true as const, facts: { inputModalities: ['text' as const] } } }], skipped: 0 }),
    })
    await cache.view({ url: 'https://api.example/models', timeoutMs: 1000, maxAgeMs: 0 })
    for (const c of ctx._cleanups ?? []) await c()
    emit(id, 2, 'host_listing_cache_and_barrel', {
      models_updated: modelUpdatedCount,
      effect_disposed: effectDisposed,
      public_url: PUBLIC_BASE_URL,
      default_max_tokens: DEFAULT_MAX_TOKENS,
      has_adapter_ctor: typeof DeepSeekAdapter === 'function',
      has_cache_ctor: typeof ModelListingCache === 'function',
      has_resolve_listed: typeof resolveListedCatalog === 'function',
      has_file_id: typeof DeepSeekFileId === 'function',
    })
  } finally {
    globalThis.fetch = origFetch
  }
  console.log(`CASE_PASS|${id}`)
}

// Keep LlmRuntime/ToolCallId imported for type parity
void [LlmRuntime, ToolCallId]
await case1()
await case2()
await case3()
await case4()
console.log('ALL_SPEC_PASS|4')
