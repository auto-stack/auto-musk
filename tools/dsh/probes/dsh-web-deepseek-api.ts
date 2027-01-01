// Differential probe for PLAN-263 (`@deepseek-ai/dsh-web-deepseek-api`).
import {
  DEEPSEEK_DEFAULT_COUNT,
  DEEPSEEK_FETCH_API_PROVIDER_ID,
  DEEPSEEK_SEARCH_API_PROVIDER_ID,
  DEEPSEEK_SEARCH_REQUESTS_PER_SECOND,
  DEEPSEEK_WEB_API_BASE_URL,
  DeepSeekFetchApiProvider,
  DeepSeekSearchApiProvider,
  apply,
  mapSearchResponse,
} from './rc/packages/web/web-deepseek-api/src/index.ts'
import {
  hasDeepSeekWebCredential,
  isDeepSeekWebAuthReady,
} from './rc/packages/web/web-deepseek-api/src/transport.ts'

const guidance = (subject: 'Search' | 'Fetch') => ({
  subject,
  plugin: 'web-deepseek-api',
  custom: false,
  baseURLField: 'searchBaseURL',
  apiKeyEnvField: 'searchApiKeyEnv',
})

async function case1() {
  const authEmpty = { sources: [{ kind: 'api-key' as const, baseURL: DEEPSEEK_WEB_API_BASE_URL, key: '' }] }
  const authOk = { sources: [{ kind: 'api-key' as const, baseURL: DEEPSEEK_WEB_API_BASE_URL, key: 'sk-1' }] }
  const mapped = mapSearchResponse({
    results: [
      { url: 'https://a.test', title: 'A', snippet: 'snip', summary: 'sum', date: '2026-01-01' },
      { url: 'https://b.test', title: '', snippet: '', date: null },
    ],
  })
  let badCode = ''
  try {
    mapSearchResponse({})
  } catch (e: unknown) {
    badCode = String((e as { code?: string }).code ?? '')
  }
  const ready = await isDeepSeekWebAuthReady(authOk, '/search')
  console.log(`TRACE|${JSON.stringify({
    case: 'case_1_transport_and_mapping',
    step: 1,
    op: 'transport_and_mapping',
    searchId: DEEPSEEK_SEARCH_API_PROVIDER_ID,
    fetchId: DEEPSEEK_FETCH_API_PROVIDER_ID,
    defaultCount: DEEPSEEK_DEFAULT_COUNT,
    defaultRps: DEEPSEEK_SEARCH_REQUESTS_PER_SECOND,
    hasEmpty: hasDeepSeekWebCredential(authEmpty),
    hasOk: hasDeepSeekWebCredential(authOk),
    mappedCount: mapped.sources.length,
    pub0: mapped.sources[0]?.publishedAt ?? '',
    pub1: mapped.sources[1]?.publishedAt === undefined ? 'ABSENT' : 'PRESENT',
    badCode,
    ready,
  })}`)
  console.log('CASE_PASS|case_1_transport_and_mapping')
}

async function case2() {
  const origFetch = globalThis.fetch
  const auth = { sources: [{ kind: 'api-key' as const, baseURL: 'https://tools.test/v1/tools/', key: 'sk-api' }] }
  try {
    globalThis.fetch = (async () => new Response(JSON.stringify({ content: '# Hello' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })) as typeof fetch
    const fp = new DeepSeekFetchApiProvider(() => ({ auth, guidance: guidance('Fetch') }))
    const fres = await fp.fetch({ url: 'https://page.test' })

    let capUrl = ''
    let capInit: RequestInit | undefined
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      capUrl = String(input)
      capInit = init
      return new Response(JSON.stringify({
        results: [{ url: 'https://doc.test', title: 'Doc', snippet: 'sn', summary: 'msum', date: null }],
      }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }) as typeof fetch
    const sp = new DeepSeekSearchApiProvider(() => ({
      auth,
      guidance: guidance('Search'),
      count: 10,
      requestsPerSecond: 5,
    }))
    const sres = await sp.search({ query: 'auto' })
    const hdrs = (capInit?.headers ?? {}) as Record<string, string>
    console.log(`TRACE|${JSON.stringify({
      case: 'case_2_search_and_fetch_providers',
      step: 1,
      op: 'search_and_fetch',
      searchSources: sres.sources.length,
      url0: sres.sources[0]?.url ?? '',
      summary0: sres.sources[0]?.summary ?? '',
      endpoint: capUrl,
      redirect: capInit?.redirect ?? '',
      authHeader: hdrs.authorization ?? '',
      fetchStatus: fres.statusCode,
      fetchKind: fres.body.kind,
      fetchContent: fres.body.kind === 'text' ? fres.body.content : '',
    })}`)
    console.log('CASE_PASS|case_2_search_and_fetch_providers')
  } finally {
    globalThis.fetch = origFetch
  }
}

async function case3() {
  const sRegs: Array<{ id: string }> = []
  const fRegs: Array<{ id: string }> = []
  const web = {
    registerSearchProvider: (e: { id: string }) => { sRegs.push(e) },
    registerFetchProvider: (e: { id: string }) => { fRegs.push(e) },
  }
  const ctx = { web, get: (k: string) => (k === 'web' ? web : undefined) }
  const vol = <T,>(v: T) => ({ get: () => v })
  apply(ctx as never, {
    count: vol(10),
    searchRequestsPerSecond: vol(5),
    sendOriginalQuestion: vol(true),
    searchBilling: vol('auto'),
    fetchBilling: vol('auto'),
    searchBaseURL: vol(undefined),
    searchApiKeyEnv: vol(undefined),
    fetchBaseURL: vol(undefined),
    fetchApiKeyEnv: vol(undefined),
  } as never)

  const origFetch = globalThis.fetch
  const rejCalls: string[] = []
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: 'expired' }), {
    status: 401,
    headers: { 'content-type': 'application/json' },
  })) as typeof fetch
  try {
    const auth = {
      sources: [{
        kind: 'account' as const,
        baseURL: 'https://acc.test/v1/tools',
        resolveToken: async () => 'tok-401',
        rejectToken: async (tok: string) => { rejCalls.push(tok) },
      }],
    }
    const fp = new DeepSeekFetchApiProvider(() => ({ auth, guidance: guidance('Fetch') }))
    try {
      await fp.fetch({ url: 'https://p.test' })
      console.log(`TRACE|${JSON.stringify({
        case: 'case_3_account_401_and_plugin_apply',
        step: 1,
        op: 'account_401_and_apply',
        code: 'NO_ERROR',
        hasSignin: false,
        rejCount: -1,
        searchId: '',
        fetchId: '',
      })}`)
    } catch (e: unknown) {
      const err = e as { code?: string; message?: string }
      console.log(`TRACE|${JSON.stringify({
        case: 'case_3_account_401_and_plugin_apply',
        step: 1,
        op: 'account_401_and_apply',
        code: err.code ?? '',
        hasSignin: String(err.message ?? '').includes('sign in to DeepSeek again'),
        rejCount: rejCalls.length,
        searchId: sRegs[0]?.id ?? '',
        fetchId: fRegs[0]?.id ?? '',
      })}`)
    }
    console.log('CASE_PASS|case_3_account_401_and_plugin_apply')
  } finally {
    globalThis.fetch = origFetch
  }
}

await case1()
await case2()
await case3()
console.log('ALL_SPEC_PASS|3')
