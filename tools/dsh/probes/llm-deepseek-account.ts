import { Context } from './rc/vendor/cordis/src/index.ts'
import { ACCOUNT_QUOTA_EXCEEDED_CODE, APP_IDENTITY, LlmError, QUOTA_EXCEEDED_CODE } from './rc/packages/llm/llm/src/index.ts'
import * as Account from './rc/packages/llm/llm-deepseek-account/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function makeCtx(tokenRef: { value: string | undefined }, rejectCalls: string[]) {
  let configurable: any[] = []
  let adapter: any = undefined
  const ctx: any = {
    fiber: { id: 'f1', entry: { options: { id: 'custom-acct-ns' } } },
    reflect: { _root_id: 0, get: () => undefined },
    logger: { warn: () => {} },
    llm: {
      registerConfigurableProviders: (list: any[]) => {
        configurable = list
        return {
          replace: (next: any[]) => { configurable = next },
        }
      },
      registerAdapter: (_provs: string[], a: any) => {
        adapter = a
        return { replace: () => {} }
      },
    },
    inject: () => {},
    get: (svc: string) => {
      if (svc === 'deepseekAccount') {
        return {
          resolveToken: async () => tokenRef.value,
          rejectToken: async (tok: string) => { rejectCalls.push(tok) },
        }
      }
      return undefined
    },
    on: () => {},
    emit: () => {},
    effect: (fn: () => () => void) => { fn() },
    _listConfigurable: () => configurable,
    _getAdapter: () => adapter,
  }
  return ctx
}

function syncErrMsg(fn: () => unknown): string {
  try {
    fn()
    return ''
  } catch (e: unknown) {
    return e instanceof Error ? e.message : String(e)
  }
}

async function case1(): Promise<void> {
  const id = 'case_1_config_and_overrides'
  const def = Account.resolveAccountOptions({})
  const custom = Account.resolveAccountOptions({ baseURL: 'http://127.0.0.1:9/anthropic' })
  const plain = Account.plainAccountOptions(Account.Config({
    modelsTimeoutMs: 7,
    modelOverrides: { 'deepseek-flash': { contextWindow: 9 } },
  }))
  emit(id, 1, 'defaults_and_plain_options', {
    def_catalog: def.catalog,
    custom_url: custom.catalog.url,
    plain_timeout: plain.modelsTimeoutMs,
    plain_max_age: plain.modelsMaxAgeMs,
    plain_has_models: 'models' in plain,
    plain_has_api_key_env: 'apiKeyEnv' in plain,
    plain_flash_ctx: plain.modelOverrides?.['deepseek-flash']?.contextWindow ?? null,
  })

  const ov = Account.resolveAccountOptions({
    modelOverrides: {
      'deepseek-flash': { contextWindow: 524288, imagePixelBudget: 'low', inputModalities: [] },
    },
  }).modelOverrides['deepseek-flash']
  const retiredMsg = syncErrMsg(() => Account.resolveAccountOptions({ models: [] } as any))
  const emptyKeyMsg = syncErrMsg(() => Account.resolveAccountOptions({ modelOverrides: { '': {} } }))
  const idKeyMsg = syncErrMsg(() => Account.resolveAccountOptions({ modelOverrides: { 'deepseek-flash': { id: 'other' } as any } }))
  const badCtxMsg = syncErrMsg(() => Account.resolveAccountOptions({ modelOverrides: { 'deepseek-flash': { contextWindow: 0 } } }))
  emit(id, 2, 'overrides_and_rejections', {
    ov_ctx: ov.contextWindow ?? null,
    ov_budget: ov.imagePixelBudget ?? null,
    ov_has_modalities: 'inputModalities' in ov,
    retired_rejected: retiredMsg.includes('models is no longer configurable'),
    empty_key_rejected: emptyKeyMsg.includes('modelOverrides keys must be non-empty'),
    id_key_rejected: idKeyMsg.includes('sets "id"'),
    bad_ctx_rejected: badCtxMsg.includes('contextWindow must be a positive integer'),
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_discovery_badges_and_gating'
  const origFetch = globalThis.fetch
  const tokenRef: { value: string | undefined } = { value: undefined }
  const seenHeaders: Array<string | null> = []
  let includeStale = false
  try {
    globalThis.fetch = (async (_url: string | URL, init?: RequestInit) => {
      const h = new Headers(init?.headers)
      seenHeaders.push(h.get('x-dsh-auth-token'))
      const data: any[] = [
        {
          id: 'deepseek-flash',
          name: 'DeepSeek Flash',
          input_modalities: ['text'],
          output_modalities: ['text'],
          api_capabilities: { anthropic_messages: {} },
          client_metadata: { [APP_IDENTITY.product]: { badge: { text: 'New', tone: 'info' } } },
        },
        {
          id: 'deepseek-future',
          output_modalities: ['text'],
          api_capabilities: { anthropic_messages: {} },
          client_requirements: { [APP_IDENTITY.product]: { min_version: '99.0.0' } },
        },
      ]
      if (includeStale) {
        data.push({
          id: 'stale-model',
          name: 'Stale Model',
          context_window: 1_048_576,
          max_output_tokens: 393_216,
          input_modalities: ['text'],
          output_modalities: ['text'],
          api_capabilities: { anthropic_messages: {} },
          client_requirements: { [APP_IDENTITY.product]: { min_version: '0.0.1' } },
        })
      }
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ data }),
      } as Response
    }) as typeof fetch

    const ctx = makeCtx(tokenRef, [])
    const cfg = Account.Config({
      modelsMaxAgeMs: 0,
      modelOverrides: { 'stale-model': { contextWindow: 1024 } },
    })
    Account.apply(ctx as Context, cfg)
    const signedOut = await ctx._getAdapter().listModels('deepseek-account')

    tokenRef.value = 'acct-tok-1'
    const signedIn = await ctx._getAdapter().listModels('deepseek-account')
    let futureCode = ''
    try {
      await ctx._getAdapter().prepareCall('deepseek-account', 'deepseek-future')
    } catch (e: any) {
      futureCode = e.code
    }
    const errBefore = ctx._listConfigurable()[0]?.error ?? null
    emit(id, 1, 'discovery_auth_badge_and_gate', {
      signed_out_len: signedOut.length,
      sent_header: seenHeaders[0] ?? null,
      signed_in_len: signedIn.length,
      first_id: signedIn[0]?.id ?? null,
      first_badge: signedIn[0]?.badge ?? null,
      future_code: futureCode,
    })

    includeStale = true
    await ctx._getAdapter().listModels('deepseek-account')
    const errAfter = ctx._listConfigurable()[0]?.error ?? null
    emit(id, 2, 'stale_override_directory_error', {
      had_error_before: typeof errBefore === 'string' && errBefore.includes('stale-model'),
      error_after: errAfter,
    })
  } finally {
    globalThis.fetch = origFetch
  }
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_auth_quota_and_401'
  const origFetch = globalThis.fetch
  const tokenRef: { value: string | undefined } = { value: undefined }
  const rejectCalls: string[] = []
  try {
    let mode: '402' | '401' | '500' = '402'
    globalThis.fetch = (async (url: string | URL) => {
      if (String(url).endsWith('/models')) {
        return new Response(null, { status: 404 })
      }
      if (mode === '402') {
        return new Response(JSON.stringify({
          error: { code: 'insufficient_balance', message: 'Insufficient balance' },
        }), { status: 402 })
      }
      if (mode === '401') {
        return new Response('Unauthorized', { status: 401 })
      }
      return new Response('Server error', { status: 500 })
    }) as typeof fetch

    const ctx = makeCtx(tokenRef, rejectCalls)
    Account.apply(ctx as Context, Account.Config({}))
    let missingCode = ''
    try {
      const it = ctx._getAdapter().stream({ provider: 'deepseek-account', model: 'deepseek-flash', messages: [] })
      await it[Symbol.asyncIterator]().next()
    } catch (e: any) {
      missingCode = e.code
    }
    emit(id, 1, 'missing_account_token', {
      missing_code: missingCode,
    })

    tokenRef.value = 'acct-tok-2'
    const runStreamCode = async (): Promise<string> => {
      try {
        const it = ctx._getAdapter().stream({ provider: 'deepseek-account', model: 'deepseek-flash', messages: [] })
        for await (const ch of it) {
          if (ch.type === 'finish' && ch.finish.kind === 'error') return ch.finish.failure.code
        }
        return ''
      } catch (e: any) {
        return e instanceof LlmError ? e.code : (e?.code ?? String(e))
      }
    }
    mode = '402'
    const quotaCode = await runStreamCode()
    mode = '500'
    const err500Code = await runStreamCode()
    const rejectsBefore401 = rejectCalls.length
    mode = '401'
    const unauthCode = await runStreamCode()
    emit(id, 2, 'quota_500_and_401_mapping', {
      quota_code: quotaCode,
      quota_is_account: quotaCode === ACCOUNT_QUOTA_EXCEEDED_CODE && quotaCode !== QUOTA_EXCEEDED_CODE,
      err500_is_llm_error: err500Code !== '' && err500Code !== 'ACCOUNT_TOKEN_INVALID',
      rejects_before_401: rejectsBefore401,
      unauth_code: unauthCode,
      reject_calls: rejectCalls,
    })
  } finally {
    globalThis.fetch = origFetch
  }
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_apply_validation_and_fallback'
  const origFetch = globalThis.fetch
  const tokenRef: { value: string | undefined } = { value: 'acct-tok-3' }
  try {
    globalThis.fetch = (async () => {
      throw new Error('listing offline')
    }) as typeof fetch

    const ctxBad = makeCtx(tokenRef, [])
    const badMsg = syncErrMsg(() => Account.apply(ctxBad as Context, Account.Config({ models: [] } as any)))
    emit(id, 1, 'retired_models_rejected_at_apply', {
      bad_rejected: badMsg.includes('models is no longer configurable'),
      registered_count: ctxBad._listConfigurable().length,
    })

    const ctxOk = makeCtx(tokenRef, [])
    Account.apply(ctxOk as Context, Account.Config({}))
    const fallbackPrep = await ctxOk._getAdapter().prepareCall('deepseek-account', 'deepseek-flash')
    emit(id, 2, 'listing_failure_fallback', {
      fallback_id: fallbackPrep.model.id,
      ns: ctxOk._listConfigurable()[0]?.settingsNs ?? null,
    })
  } finally {
    globalThis.fetch = origFetch
  }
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
