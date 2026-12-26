import { Context } from './rc/vendor/cordis/src/index.ts'
import WebRuntime, {
  WebError,
  type WebFetchProvider,
  type WebFetchResult,
  type WebSearchProvider,
  type WebSearchRequest,
  type WebSearchResult,
} from './rc/packages/web/web/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function makeSearchProvider(
  id: string,
  available: boolean,
  search: (request: WebSearchRequest, signal?: AbortSignal) => Promise<WebSearchResult>,
  extra?: Partial<Pick<WebSearchProvider, 'title' | 'description' | 'ready'>>,
): WebSearchProvider {
  return { id, available: () => available, search, ...extra }
}

function makeFetchProvider(
  id: string,
  available: boolean,
  result: WebFetchResult,
  extra?: Partial<Pick<WebFetchProvider, 'title' | 'description' | 'ready'>>,
): WebFetchProvider {
  return { id, available: () => available, fetch: () => Promise.resolve(result), ...extra }
}

function searchResult(marker: string, overrides: Partial<WebSearchResult> = {}): WebSearchResult {
  return { content: marker, sources: [], truncated: false, ...overrides }
}

function fetchResult(marker: string): WebFetchResult {
  return { url: 'https://example.com', statusCode: 200, body: { kind: 'text', content: marker }, truncated: false }
}

async function captureAsyncErr(fn: () => Promise<unknown>): Promise<{ name: string; code: string; msg: string }> {
  try {
    await fn()
    return { name: '', code: '', msg: '' }
  } catch (e: unknown) {
    if (e instanceof WebError) return { name: e.name, code: e.code, msg: e.message }
    if (e instanceof Error) return { name: e.name, code: '', msg: e.message }
    return { name: '', code: '', msg: String(e) }
  }
}

function captureSyncErr(fn: () => unknown): { name: string; code: string; msg: string } {
  try {
    fn()
    return { name: '', code: '', msg: '' }
  } catch (e: unknown) {
    if (e instanceof WebError) return { name: e.name, code: e.code, msg: e.message }
    if (e instanceof Error) return { name: e.name, code: '', msg: e.message }
    return { name: '', code: '', msg: String(e) }
  }
}

async function mountWeb(config: { searchProvider?: string; fetchProvider?: string } = {}): Promise<{ ctx: Context; web: WebRuntime }> {
  const ctx = new Context()
  await ctx.plugin(WebRuntime, config)
  return { ctx, web: ctx.web }
}

async function case1(): Promise<void> {
  const id = 'case_1_registration_listing_events_and_hmr'
  const { ctx, web } = await mountWeb()
  const observed: string[][] = []
  const warnings: string[] = []
  ctx.on('web/providers-changed', () => {
    observed.push(web.listProviders().fetch.map((p) => p.id))
  })
  const origWarn = ctx.logger.warn.bind(ctx.logger)
  ctx.logger.warn = ((msg: unknown) => {
    warnings.push(typeof msg === 'string' ? msg : (msg instanceof Error ? msg.message : String(msg)))
  }) as typeof ctx.logger.warn

  const disposeS = web.registerSearchProvider(makeSearchProvider('shared', true, () => Promise.resolve(searchResult('s')), { title: 'Shared Search' }))
  const dup = captureSyncErr(() => web.registerSearchProvider(makeSearchProvider('shared', true, () => Promise.resolve(searchResult('s2')))))
  const disposeF = web.registerFetchProvider(makeFetchProvider('shared', false, fetchResult('f'), {
    title: 'Shared Fetch',
    description: { en: 'Direct fetch', zh: '本机获取' },
  }))
  const listBefore = web.listProviders()

  ctx.on('web/providers-changed', () => { throw new Error('sync boom') })
  ctx.on('web/providers-changed', () => Promise.reject(new Error('async boom')))
  const dispose2 = web.registerSearchProvider(makeSearchProvider('second', true, () => Promise.resolve(searchResult('2'))))
  await Promise.resolve()
  await Promise.resolve()
  dispose2()
  await Promise.resolve()
  await Promise.resolve()

  ctx.logger.warn = origWarn
  disposeS()
  disposeF()
  emit(id, 1, 'registration_dup_and_events', {
    dup_name: dup.name,
    dup_code: dup.code,
    list_before: listBefore,
    observed_fetch_after_each: observed,
    list_after_dispose: web.listProviders(),
    saw_listener_warning: warnings.some((w) => w.includes('web/providers-changed listener failed')),
  })

  const fiber = await ctx.plugin(Object.assign((inner: Context) => {
    inner.web.registerSearchProvider(makeSearchProvider('hmr', true, () => Promise.resolve(searchResult('hmr'))))
  }, { inject: ['web'] }))
  const during = await web.search({ query: 'q' })
  await fiber.dispose()
  const after = await captureAsyncErr(() => web.search({ query: 'q' }))
  emit(id, 2, 'hmr_fiber_disposal', {
    during_content: during.content,
    after_code: after.code,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_selection_and_route_preference'
  const { ctx, web } = await mountWeb()
  const noneErr = await captureAsyncErr(() => web.search({ query: 'q' }))
  web.registerSearchProvider(makeSearchProvider('deepseek-official', true, () => Promise.resolve(searchResult('messages'))))
  web.registerSearchProvider(makeSearchProvider('deepseek-search-api', true, () => Promise.resolve(searchResult('api'))))
  const rOfficial = await web.search({ query: 'q', llmProvider: 'deepseek-official' })
  const rAccount = await web.search({ query: 'q', llmProvider: 'deepseek-account' })
  const rOther = await web.search({ query: 'q', llmProvider: 'openai' })
  const rNone = await web.search({ query: 'q' })
  emit(id, 1, 'deepseek_route_preference', {
    none_err_code: noneErr.code,
    official: rOfficial.content,
    account: rAccount.content,
    other: rOther.content,
    no_route: rNone.content,
  })

  const ctx2 = new Context()
  await ctx2.plugin(WebRuntime, {})
  ctx2.web.registerSearchProvider(makeSearchProvider('a', true, () => Promise.resolve(searchResult('a'))))
  ctx2.web.registerSearchProvider(makeSearchProvider('b', true, () => Promise.resolve(searchResult('b'))))
  const amb = await captureAsyncErr(() => ctx2.web.search({ query: 'q' }))

  const ctx3 = new Context()
  await ctx3.plugin(WebRuntime, { searchProvider: 'missing' })
  const missing = await captureAsyncErr(() => ctx3.web.search({ query: 'q' }))

  const ctx4 = new Context()
  await ctx4.plugin(WebRuntime, { searchProvider: 'down' })
  ctx4.web.registerSearchProvider(makeSearchProvider('down', false, () => Promise.resolve(searchResult('down'))))
  const unavail = await captureAsyncErr(() => ctx4.web.search({ query: 'q' }))

  emit(id, 2, 'ambiguous_missing_and_unavailable', {
    amb_code: amb.code,
    amb_msg: amb.msg,
    missing_code: missing.code,
    unavail_code: unavail.code,
  })
  await ctx.fiber.dispose()
  await ctx2.fiber.dispose()
  await ctx3.fiber.dispose()
  await ctx4.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_max_results_and_abort_signal'
  const { ctx, web } = await mountWeb()
  let gotSignalSame = false
  const ctrl = new AbortController()
  web.registerSearchProvider(makeSearchProvider('exa', true, (req, sig) => {
    gotSignalSame = sig === ctrl.signal
    if (req.query === 'big') {
      return Promise.resolve(searchResult('big', {
        sources: [{ url: 'https://1' }, { url: 'https://2' }, { url: 'https://3' }],
      }))
    }
    return Promise.resolve(searchResult('small', {
      sources: [{ url: 'https://1' }],
    }))
  }))
  const capped = await web.search({ query: 'big', maxResults: 2 }, ctrl.signal)
  const within = await web.search({ query: 'small', maxResults: 5 })
  const unbounded = await web.search({ query: 'big' })
  emit(id, 1, 'max_results_capping', {
    signal_forwarded: gotSignalSame,
    capped_len: capped.sources.length,
    capped_truncated: capped.truncated,
    capped_urls: capped.sources.map((s) => s.url),
    within_len: within.sources.length,
    within_truncated: within.truncated,
    unbounded_len: unbounded.sources.length,
    unbounded_truncated: unbounded.truncated,
  })

  const fNone = await captureAsyncErr(() => web.fetch({ url: 'https://example.com' }))
  web.registerFetchProvider(makeFetchProvider('http', true, fetchResult('ok-body')))
  const fRes = await web.fetch({ url: 'https://example.com' })
  emit(id, 2, 'fetch_independent_of_search', {
    missing_code: fNone.code,
    status_code: fRes.statusCode,
    body_content: fRes.body.content,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_readiness_env_and_web_error'
  const { ctx, web } = await mountWeb({ fetchProvider: 'deepseek' })
  const sAsked: Array<string | undefined> = []
  const fAsked: Array<string | undefined> = []
  web.registerSearchProvider(makeSearchProvider('deepseek-official', true, () => Promise.resolve(searchResult('m')), {
    ready: (llm) => { sAsked.push(llm); return Promise.resolve(false) },
  }))
  web.registerSearchProvider(makeSearchProvider('deepseek-search-api', true, () => Promise.resolve(searchResult('a'))))
  const srOfficial = await web.searchReady('deepseek-official')
  const srOther = await web.searchReady('openai')

  web.registerFetchProvider(makeFetchProvider('deepseek', true, fetchResult('d'), {
    ready: (llm) => { fAsked.push(llm); return Promise.resolve(false) },
  }))
  const fr = await web.fetchReady('deepseek-official')
  emit(id, 1, 'readiness_routing', {
    sr_official: srOfficial,
    sr_other: srOther,
    s_asked: sAsked,
    fr,
    f_asked: fAsked,
  })

  const ctx2 = new Context()
  await ctx2.plugin(WebRuntime, { searchProvider: 'down' })
  ctx2.web.registerSearchProvider(makeSearchProvider('down', false, () => Promise.resolve(searchResult('d')), {
    ready: () => Promise.resolve(false),
  }))
  const srFail = await ctx2.web.searchReady('deepseek-official')

  const origEnv = process.env.DSH_WEB_SEARCH_PROVIDER
  process.env.DSH_WEB_SEARCH_PROVIDER = 'env-pick'
  const ctx3 = new Context()
  try {
    await ctx3.plugin(WebRuntime, {})
  } finally {
    if (origEnv === undefined) delete process.env.DSH_WEB_SEARCH_PROVIDER
    else process.env.DSH_WEB_SEARCH_PROVIDER = origEnv
  }
  ctx3.web.registerSearchProvider(makeSearchProvider('env-pick', true, () => Promise.resolve(searchResult('from-env'))))
  ctx3.web.registerSearchProvider(makeSearchProvider('other', true, () => Promise.resolve(searchResult('other'))))
  const envRes = await ctx3.web.search({ query: 'q' })
  const err = new WebError('boom', 'WEB_INVALID_URL')
  const binding = web.typertRemote
  emit(id, 2, 'readiness_selection_failure_env_and_error', {
    sr_on_selection_failure: srFail,
    env_selected: envRes.content,
    err_name: err.name,
    err_code: err.code,
    err_is_error: err instanceof Error,
    typert_service_key: binding.serviceKey,
    typert_namespace: binding.namespace,
    typert_frozen: Object.isFrozen(binding),
  })
  await ctx.fiber.dispose()
  await ctx2.fiber.dispose()
  await ctx3.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

void main()
