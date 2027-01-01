// Differential probe for PLAN-262 (`@deepseek-ai/dsh-web-search-deepseek`).
import {
  DEEPSEEK_DEFAULT_API_VERSION,
  DEEPSEEK_DEFAULT_BASE_URL,
  DEEPSEEK_DEFAULT_MAX_TOKENS,
  DEEPSEEK_DEFAULT_MAX_USES,
  DEEPSEEK_DEFAULT_MODEL,
  DEEPSEEK_PROVIDER_ID,
  DeepSeekSearchProvider,
  apply,
} from './rc/packages/web/web-search-deepseek/src/index.ts'
import {
  citationSnippets,
  mapAnthropicResponse,
} from './rc/packages/web/web-search-deepseek/src/provider.ts'

function samplePayload() {
  return {
    content: [
      {
        type: 'text',
        text: 'hi',
        citations: [
          { type: 'web_search_location', url: 'https://a.test', cited_text: 'first cite' },
          { url: 'https://a.test', cited_text: 'second cite' },
          { url: 'https://b.test', cited_text: 'b cite' },
        ],
      },
      {
        type: 'web_search_tool_result',
        content: [
          { type: 'web_search_result', url: 'https://a.test', title: 'A', page_age: '2 days ago' },
          { type: 'web_search_result', url: 'https://b.test', snippet: 'own snippet' },
          { type: 'web_search_result', url: 'https://a.test', title: 'DUP' },
          { type: 'other', url: 'https://c.test' },
        ],
      },
    ],
  }
}

async function case1() {
  const payload = samplePayload()
  const mapped = mapAnthropicResponse(payload)
  const s0 = mapped.sources[0]
  const s1 = mapped.sources[1]
  let noRbCode = ''
  try {
    mapAnthropicResponse({ content: [] })
  } catch (e: unknown) {
    noRbCode = String((e as { code?: string }).code ?? '')
  }
  const pOk = new DeepSeekSearchProvider(() => ({
    apiKey: 'k',
    baseURL: DEEPSEEK_DEFAULT_BASE_URL,
    model: DEEPSEEK_DEFAULT_MODEL,
    apiVersion: DEEPSEEK_DEFAULT_API_VERSION,
    maxTokens: DEEPSEEK_DEFAULT_MAX_TOKENS,
    maxUses: DEEPSEEK_DEFAULT_MAX_USES,
  }))
  const pBad = new DeepSeekSearchProvider(() => ({
    apiKey: 'k',
    baseURL: DEEPSEEK_DEFAULT_BASE_URL,
    model: DEEPSEEK_DEFAULT_MODEL,
    apiVersion: DEEPSEEK_DEFAULT_API_VERSION,
    maxTokens: 0,
    maxUses: 1,
  }))
  const cs = citationSnippets(payload.content)
  console.log(
    `TRACE|${JSON.stringify({
      case: 'case_1_mapping_and_availability',
      step: 1,
      op: 'map_and_availability',
      providerId: DEEPSEEK_PROVIDER_ID,
      sourceCount: mapped.sources.length,
      url0: s0?.url ?? '',
      snippet0: s0?.snippet ?? '',
      publishedAt0: s0?.publishedAt ?? '',
      url1: s1?.url ?? '',
      snippet1: s1?.snippet ?? '',
      truncated: mapped.truncated,
      noRbCode,
      avOk: pOk.available(),
      avBad: pBad.available(),
      citeA: cs.get('https://a.test') ?? '',
    })}`,
  )
  console.log('CASE_PASS|case_1_mapping_and_availability')
}

async function case2() {
  const origFetch = globalThis.fetch
  const recs: unknown[] = []
  let capUrl = ''
  let capInit: RequestInit | undefined
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    capUrl = String(input)
    capInit = init
    return new Response(JSON.stringify(samplePayload()), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })
  }) as typeof fetch
  try {
    const p = new DeepSeekSearchProvider(() => ({
      apiKey: 'sk-test',
      baseURL: 'https://search.example.test/v1',
      model: 'deepseek-v4-flash',
      apiVersion: '2023-06-01',
      maxTokens: 128,
      maxUses: 2,
      recordRequest: (r) => { recs.push(r) },
    }))
    const res = await p.search({ query: 'auto lang' })
    const s0 = res.sources[0]
    const hdrs = (capInit?.headers ?? {}) as Record<string, string>
    console.log(
      `TRACE|${JSON.stringify({
        case: 'case_2_provider_search_and_headers',
        step: 1,
        op: 'search_and_headers',
        sourceCount: res.sources.length,
        url0: s0?.url ?? '',
        snippet0: s0?.snippet ?? '',
        recCount: recs.length,
        endpoint: capUrl,
        redirect: capInit?.redirect ?? '',
        apiKeyHeader: hdrs['x-api-key'] ?? '',
        apiVersionHeader: hdrs['anthropic-version'] ?? '',
      })}`,
    )
    console.log('CASE_PASS|case_2_provider_search_and_headers')
  } finally {
    globalThis.fetch = origFetch
  }
}

async function case3() {
  const regs: Array<{ id: string; description?: { en?: string } }> = []
  const web = { registerSearchProvider: (e: { id: string; description?: { en?: string } }) => { regs.push(e) } }
  const ctx = {
    web,
    get: (k: string) => (k === 'web' ? web : undefined),
  }
  const vol = <T,>(v: T) => ({ get: () => v })
  apply(ctx as never, {
    apiKey: vol('ds-k'),
    apiKeyEnv: vol('DEEPSEEK_API_KEY'),
    baseURL: vol('https://cfg.example.test/v1'),
    model: vol(DEEPSEEK_DEFAULT_MODEL),
    apiVersion: vol(DEEPSEEK_DEFAULT_API_VERSION),
    maxTokens: vol(DEEPSEEK_DEFAULT_MAX_TOKENS),
    maxUses: vol(DEEPSEEK_DEFAULT_MAX_USES),
  } as never)

  const origFetch = globalThis.fetch
  const rejCalls: string[] = []
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: 'expired token' }), {
    status: 401,
    headers: { 'content-type': 'application/json' },
  })) as typeof fetch
  try {
    const p = new DeepSeekSearchProvider(() => ({
      apiKey: 'fallback-key',
      baseURL: 'https://acc.example.test/v1',
      model: 'deepseek-v4-flash',
      apiVersion: '2023-06-01',
      maxTokens: 64,
      maxUses: 1,
      resolveAccountToken: async () => 'tok-401',
      rejectAccountToken: async (tok) => { rejCalls.push(tok) },
    }))
    try {
      await p.search({ query: 'q' })
      console.log(`TRACE|${JSON.stringify({
        case: 'case_3_account_401_and_plugin_apply',
        step: 1,
        op: 'account_401_and_apply',
        code: 'NO_ERROR',
        hasSignin: false,
        rejCount: -1,
        regId: '',
        descEn: '',
      })}`)
    } catch (e: unknown) {
      const err = e as { code?: string; message?: string }
      const msg = String(err.message ?? '')
      console.log(
        `TRACE|${JSON.stringify({
          case: 'case_3_account_401_and_plugin_apply',
          step: 1,
          op: 'account_401_and_apply',
          code: err.code ?? '',
          hasSignin: msg.includes('sign in to DeepSeek again'),
          rejCount: rejCalls.length,
          regId: regs[0]?.id ?? '',
          descEn: regs[0]?.description?.en ?? '',
        })}`,
      )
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
