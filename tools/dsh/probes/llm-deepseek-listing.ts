import { APP_IDENTITY } from './rc/packages/llm/llm/src/index.ts'
import {
  DEFAULT_MODELS_MAX_AGE_MS,
  DEFAULT_MODELS_TIMEOUT_MS,
  resolveListingTiming,
} from './rc/packages/llm/llm-deepseek/src/listing-config.ts'
import {
  LISTING_TIMEOUT,
  MAX_BADGE_TEXT_LENGTH,
  modelListingURL,
  parseModelListing,
  requestModelListing,
} from './rc/packages/llm/llm-deepseek/src/listing.ts'
import { ModelListingCache } from './rc/packages/llm/llm-deepseek/src/listing-cache.ts'
import { refuseListedModel, resolveListedCatalog } from './rc/packages/llm/llm-deepseek/src/listed-catalog.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function case1(): Promise<void> {
  const id = 'case_1_v01_listing_config_and_url'
  const def = resolveListingTiming({}, 'ds')
  const custom = resolveListingTiming({ modelsTimeoutMs: 2500, modelsMaxAgeMs: 0 }, 'ds')
  let badTimeout = ''
  try { resolveListingTiming({ modelsTimeoutMs: 0 }, 'ds') } catch (e: any) { badTimeout = e.message }
  let badAge = ''
  try { resolveListingTiming({ modelsMaxAgeMs: -1 }, 'ds') } catch (e: any) { badAge = e.message }
  emit(id, 1, 'listing_config_validation', {
    def_to: DEFAULT_MODELS_TIMEOUT_MS,
    def_age: DEFAULT_MODELS_MAX_AGE_MS,
    r_def_to: def.timeoutMs,
    r_def_age: def.maxAgeMs,
    r_cus_to: custom.timeoutMs,
    r_cus_age: custom.maxAgeMs,
    bad_to: badTimeout,
    bad_age: badAge,
  })

  let badUrl = ''
  try { modelListingURL('not-a-url') } catch (e: any) { badUrl = e.name }
  emit(id, 2, 'listing_url_origins', {
    u_https: modelListingURL('https://api.deepseek.com/anthropic/v1?x=1'),
    u_443: modelListingURL('HTTPS://API.DEEPSEEK.COM:443/custom'),
    u_80: modelListingURL('http://gw.local:80/v1'),
    u_port: modelListingURL('http://gw.local:8080/v1'),
    bad_url_name: badUrl,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_parse_and_request_listing'
  const parsed = parseModelListing({
    data: [
      {
        id: 'ds-chat',
        name: 'DeepSeek Chat',
        api_capabilities: { anthropic_messages: { system_prompt_update: 'in-history', tool_update: 'addition-only' } },
        input_modalities: ['image', 'text', 'audio', 'text'],
        output_modalities: ['text'],
        context_window: 64000,
        max_output_tokens: 8192,
        client_requirements: { [APP_IDENTITY.product]: { min_version: '0.1.0' } },
        client_metadata: { [APP_IDENTITY.product]: { badge: { text: { en: ' New ', zh: ' 新 ' }, tone: 'info' } } },
      },
      { id: 'ds-chat', api_capabilities: { anthropic_messages: {} } },
      { id: '' },
      {
        id: 'ds-bad',
        api_capabilities: {},
        client_metadata: { [APP_IDENTITY.product]: { badge: { text: { zh: '只有中文' } } } },
      },
    ],
  })
  emit(id, 1, 'parse_model_listing', {
    max_badge: MAX_BADGE_TEXT_LENGTH,
    timeout_code: LISTING_TIMEOUT,
    entry_count: parsed.entries.length,
    skipped: parsed.skipped,
    e0_id: parsed.entries[0]!.id,
    e0_req: parsed.entries[0]!.requirement,
    e0_caps: parsed.entries[0]!.capabilities,
    e0_badge: parsed.entries[0]!.badge,
    e1_usable: parsed.entries[1]!.capabilities.usable,
    e1_badge_kind: parsed.entries[1]!.badge?.kind ?? '',
  })

  const origFetch = globalThis.fetch
  try {
    let mode = 'http503'
    globalThis.fetch = (async () => {
      if (mode === 'http503') return { ok: false, status: 503, text: async () => '' } as Response
      if (mode === 'badjson') return { ok: true, status: 200, text: async () => '{bad' } as Response
      return { ok: true, status: 200, text: async () => JSON.stringify({ data: [{ id: 'm-ok', api_capabilities: { anthropic_messages: {} } }] }) } as Response
    }) as typeof fetch
    let c503 = ''; let s503 = 0
    try { await requestModelListing('https://api.example/models', {}, new AbortController().signal) } catch (e: any) { c503 = e.code; s503 = e.failure.status }
    mode = 'badjson'
    let cBad = ''
    try { await requestModelListing('https://api.example/models', {}, new AbortController().signal) } catch (e: any) { cBad = e.code }
    mode = 'ok'
    const okList = await requestModelListing('https://api.example/models', {}, new AbortController().signal)
    emit(id, 2, 'request_model_listing', {
      c_503: c503,
      s_503: s503,
      c_bad_json: cBad,
      ok_count: okList.entries.length,
      ok_id: okList.entries[0]!.id,
    })
  } finally {
    globalThis.fetch = origFetch
  }
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_listing_cache'
  let nowMs = 1000
  let cred: string | undefined = 'sk-1'
  let loadCount = 0
  let shouldFail = false
  let infos = 0
  let warns = 0
  let changes = 0
  const mkList = (mid: string) => ({
    entries: [{ id: mid, requirement: { kind: 'none' as const }, capabilities: { usable: true as const, facts: { inputModalities: ['text' as const] } } }],
    skipped: 0,
  })
  const settings = { url: 'https://api.example/models', timeoutMs: 5000, maxAgeMs: 0 }
  const cache = new ModelListingCache({
    settings: () => settings,
    credential: async () => cred,
    load: async () => {
      loadCount += 1
      if (shouldFail) throw new Error('boom')
      return mkList(loadCount === 1 ? 'm1' : 'm2')
    },
    now: () => nowMs,
    info: () => { infos += 1 },
    warn: () => { warns += 1 },
    changed: () => { changes += 1 },
  })
  const [v1a, v1b] = await Promise.all([cache.view(settings), cache.view(settings)])
  emit(id, 1, 'cache_first_load_and_dedup', {
    auth: v1a.authenticated,
    same_id: v1a.listing?.entries[0]?.id === v1b.listing?.entries[0]?.id,
    id0: v1a.listing?.entries[0]?.id ?? '',
    loads: loadCount,
    infos,
    changes,
  })

  shouldFail = true
  cache.invalidate()
  const vFail = await cache.view(settings)
  // Second failure in streak (no invalidate -> failing stays true) must not increment warns.
  await cache.view(settings)
  for (let i = 0; i < 6; i++) await Promise.resolve()
  // Switch credential -> new scope
  shouldFail = false
  cred = 'sk-2'
  const v2 = await cache.view(settings)
  await cache.dispose()
  emit(id, 2, 'cache_failure_and_rescope', {
    fail_undef: vFail.listing === undefined,
    warns,
    v2_id: v2.listing?.entries[0]?.id ?? '',
    loads_total: loadCount,
    changes_total: changes,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_listed_catalog_and_refusal'
  const parsed = parseModelListing({
    data: [
      {
        id: 'ds-v',
        name: 'DS Vision',
        api_capabilities: { anthropic_messages: { system_prompt_update: 'leading-only', tool_update: 'leading-only' } },
        input_modalities: ['text'],
        max_output_tokens: 16000,
        client_metadata: { [APP_IDENTITY.product]: { badge: { text: 'Beta', tone: 'warning' } } },
      },
      {
        id: 'ds-future',
        api_capabilities: { anthropic_messages: {} },
        client_requirements: { [APP_IDENTITY.product]: { min_version: '9.0.0' } },
      },
      {
        id: 'ds-unknown',
        api_capabilities: { anthropic_messages: {} },
      },
      {
        id: 'ds-unusable',
        api_capabilities: {},
      },
    ],
  })
  const cat = resolveListedCatalog({
    listing: parsed.entries,
    supported: [{
      id: 'ds-v',
      inputModalities: ['text', 'image'],
      imagePixelBudget: 1000,
      systemPromptUpdate: 'in-history',
      toolUpdate: 'in-history',
    }],
    overrides: { 'ghost-model': { name: 'Ghost' } },
    routeMaxTokens: 4096,
    clientVersion: '1.2.3',
  })
  emit(id, 1, 'resolve_listed_catalog', {
    offered_ids: cat.offered.map(m => m.id),
    o0_max: cat.offered[0]!.maxTokens,
    o0_has_pix: 'imagePixelBudget' in cat.offered[0]!,
    o0_has_pu: 'systemPromptUpdate' in cat.offered[0]!,
    refusal_future: cat.refusals.get('ds-future'),
    refusal_unknown: cat.refusals.get('ds-unknown'),
    badge_dsv: cat.badges.get('ds-v'),
    prob_count: cat.problems.length,
    ov_err_count: cat.overrideErrors.length,
  })

  let upCode = ''; let unCode = ''
  try { refuseListedModel('ds-future', cat.refusals.get('ds-future')) } catch (e: any) { upCode = e.code }
  try { refuseListedModel('ds-unknown', cat.refusals.get('ds-unknown')) } catch (e: any) { unCode = e.code }
  emit(id, 2, 'refuse_listed_model', {
    up_code: upCode,
    un_code: unCode,
  })
  console.log(`CASE_PASS|${id}`)
}

await case1()
await case2()
await case3()
await case4()
console.log('ALL_SPEC_PASS|4')
