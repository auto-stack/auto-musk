import { Context } from './rc/vendor/cordis/src/index.ts'
import LlmRuntime, { APP_IDENTITY, LlmError } from './rc/packages/llm/llm/src/index.ts'
import { resolveAdapterOptions as resolveProtocolOptions } from './rc/packages/llm/llm-deepseek/src/index.ts'
import * as ApiKey from './rc/packages/llm/llm-deepseek-api-key/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

// Keep helper removed cleanly

function makeCtx(envMap: Record<string, string | undefined>, credValue?: { value: string } | Error) {
  const listeners = new Map<string, Array<() => void>>()
  const configurable: any[] = []
  let adapter: any = undefined
  const ctx: any = {
    fiber: { id: 'f1', entry: { options: { id: 'custom-ds-ns' } } },
    reflect: { _root_id: 0, get: (k: string) => k === 'launchEnvironment' ? {
      get: (name: string) => {
        const v = envMap[name]
        return v === undefined ? undefined : { value: v, source: 'process' }
      },
    } : undefined },
    logger: { warn: () => {} },
    llm: {
      registerConfigurableProviders: (list: any[]) => { configurable.push(...list) },
      registerAdapter: (_provs: string[], a: any) => {
        adapter = a
        return { replace: () => {} }
      },
    },
    inject: () => {},
    get: (svc: string) => {
      if (svc === 'launchEnvironment') {
        return {
          get: (name: string) => {
            const v = envMap[name]
            return v === undefined ? undefined : { value: v, source: 'process' }
          },
        }
      }
      if (svc === 'credentials' && credValue !== undefined) {
        return {
          resolve: async () => {
            if (credValue instanceof Error) throw credValue
            return credValue
          },
        }
      }
      return undefined
    },
    on: (ev: string, fn: () => void) => {
      const l = listeners.get(ev) ?? []
      l.push(fn)
      listeners.set(ev, l)
    },
    emit: () => {},
    effect: (fn: () => () => void) => { fn() },
    _emitVolatile: () => {
      for (const fn of listeners.get('loader/volatile-update') ?? []) fn()
    },
    _configurable: configurable,
    _getAdapter: () => adapter,
  }
  return ctx
}

async function case1(): Promise<void> {
  const id = 'case_1_v01_config_official_listing_and_validation'
  const def = ApiKey.resolveAdapterOptions({})
  const fromSchema = ApiKey.resolveAdapterOptions(ApiKey.plainOptions(ApiKey.Config({})))
  const sameBuiltIn = ApiKey.resolveAdapterOptions({ models: [...resolveProtocolOptions({}).models] })
  const customTiming = ApiKey.resolveAdapterOptions({
    baseURL: 'https://api.deepseek.com/anthropic/v1',
    modelsTimeoutMs: 7,
    modelsMaxAgeMs: 0,
  })
  emit(id, 1, 'official_listing_resolution', {
    def_listing: def.listing,
    schema_eq: JSON.stringify(fromSchema.listing) === JSON.stringify(def.listing),
    builtin_eq: JSON.stringify(sameBuiltIn.listing) === JSON.stringify(def.listing),
    custom_timing: customTiming.listing,
    default_ref: def.apiKeyEnv,
  })

  const customModels = ApiKey.resolveAdapterOptions({ models: [{ id: 'custom' }] })
  const emptyModels = ApiKey.resolveAdapterOptions({ models: [] })
  const otherOrigin = ApiKey.resolveAdapterOptions({ baseURL: 'https://gateway.example/anthropic' })
  const httpScheme = ApiKey.resolveAdapterOptions({ baseURL: 'http://api.deepseek.com/anthropic' })
  let badTimeout = ''
  try { ApiKey.resolveAdapterOptions({ models: [{ id: 'custom' }], modelsTimeoutMs: 0 }) } catch (e: any) { badTimeout = e.message }
  let badAge = ''
  try { ApiKey.resolveAdapterOptions({ models: [{ id: 'custom' }], modelsMaxAgeMs: 1.5 }) } catch (e: any) { badAge = e.message }
  emit(id, 2, 'non_listed_and_validation_errors', {
    custom_has_listing: 'listing' in customModels,
    empty_has_listing: 'listing' in emptyModels,
    other_has_listing: 'listing' in otherOrigin,
    http_has_listing: 'listing' in httpScheme,
    bad_timeout_prefix: badTimeout.startsWith('llm-deepseek-api-key: modelsTimeoutMs'),
    bad_age_prefix: badAge.startsWith('llm-deepseek-api-key: modelsMaxAgeMs'),
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_plugin_registration_and_credential_discovery'
  const ctxMissing = makeCtx({})
  const cfgCustom = ApiKey.Config({ models: [{ id: 'configured-model' }] })
  ApiKey.apply(ctxMissing as Context, cfgCustom)
  const missingModels = await ctxMissing._getAdapter().listModels('deepseek-official')
  let authMissingCode = ''
  try {
    const it = ctxMissing._getAdapter().stream({ provider: 'deepseek-official', model: 'configured-model', messages: [] })
    await it[Symbol.asyncIterator]().next()
  } catch (e: any) {
    authMissingCode = e.code
  }
  emit(id, 1, 'registration_and_missing_key', {
    cfg_count: ctxMissing._configurable.length,
    cfg_provider: ctxMissing._configurable[0].provider,
    cfg_ns: ctxMissing._configurable[0].settingsNs,
    missing_models_len: missingModels.length,
    auth_missing_code: authMissingCode,
  })

  const ctxOk = makeCtx({ DEEPSEEK_API_KEY: 'sk-valid-key' })
  ApiKey.apply(ctxOk as Context, ApiKey.Config({ models: [{ id: 'configured-model' }] }))
  const okModels = await ctxOk._getAdapter().listModels('deepseek-official')

  const ctxBad = makeCtx({ DEEPSEEK_API_KEY: 'bad\nkey' })
  ApiKey.apply(ctxBad as Context, ApiKey.Config({ models: [{ id: 'configured-model' }] }))
  let badCode = ''
  try {
    await ctxBad._getAdapter().listModels('deepseek-official')
  } catch (e: any) {
    badCode = e.code
  }
  emit(id, 2, 'present_and_malformed_key', {
    ok_count: okModels.length,
    ok_id: okModels[0].id,
    bad_code: badCode,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_official_listing_connect_and_admit'
  const origFetch = globalThis.fetch
  let failMode = false
  try {
    globalThis.fetch = (async () => {
      if (failMode) throw new Error('listing offline')
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({
          data: [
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
          ],
        }),
      } as Response
    }) as typeof fetch

    const ctx = makeCtx({ DEEPSEEK_API_KEY: 'sk-ok' })
    ApiKey.apply(ctx as Context, ApiKey.Config({}))
    const listed = await ctx._getAdapter().listModels('deepseek-official')
    let futureCode = ''
    try {
      await ctx._getAdapter().prepareCall('deepseek-official', 'deepseek-future')
    } catch (e: any) {
      futureCode = e.code
    }
    emit(id, 1, 'listed_models_and_refusal', {
      listed_count: listed.length,
      listed_id: listed[0].id,
      listed_badge: listed[0].badge,
      future_code: futureCode,
    })

    failMode = true
    const ctxFail = makeCtx({ DEEPSEEK_API_KEY: 'sk-ok' })
    ApiKey.apply(ctxFail as Context, ApiKey.Config({}))
    const fallbackPrep = await ctxFail._getAdapter().prepareCall('deepseek-official', 'deepseek-flash')
    const ac = new AbortController()
    ac.abort(new Error('cancelled'))
    let abortThrown = false
    try {
      await ctxFail._getAdapter().prepareCall('deepseek-official', 'deepseek-flash', ac.signal)
    } catch {
      abortThrown = true
    }
    emit(id, 2, 'connect_fallback_and_abort', {
      fallback_id: fallbackPrep.model.id,
      abort_thrown: abortThrown,
    })
  } finally {
    globalThis.fetch = origFetch
  }
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_volatile_update_invalidation_and_reexports'
  const origFetch = globalThis.fetch
  let loads = 0
  try {
    globalThis.fetch = (async () => {
      loads += 1
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({
          data: [
            {
              id: 'deepseek-flash',
              name: loads === 1 ? 'Flash V1' : 'Flash V2',
              input_modalities: ['text'],
              output_modalities: ['text'],
              api_capabilities: { anthropic_messages: {} },
            },
          ],
        }),
      } as Response
    }) as typeof fetch

    const cfg = ApiKey.Config({})
    const liveCfg: any = { ...cfg, modelsTimeoutMs: 5000 }
    const ctx = makeCtx({ DEEPSEEK_API_KEY: 'sk-ok' })
    ApiKey.apply(ctx as Context, liveCfg)
    const first = await ctx._getAdapter().listModels('deepseek-official')
    // Switch to custom catalog (following true -> false), invalidates listing.
    liveCfg.models = ApiKey.Config({ models: [{ id: 'custom-only' }] }).models
    ctx._emitVolatile()
    const custom = await ctx._getAdapter().listModels('deepseek-official')
    // Invalid volatile update must not throw or corrupt state.
    liveCfg.modelsTimeoutMs = 0
    ctx._emitVolatile()
    liveCfg.modelsTimeoutMs = 5000
    // Switch back to built-in (following false -> true), reloads listing.
    liveCfg.models = cfg.models
    ctx._emitVolatile()
    const second = await ctx._getAdapter().listModels('deepseek-official')
    emit(id, 1, 'volatile_follow_toggle', {
      first_name: first[0].name,
      custom_id: custom[0].id,
      second_name: second[0].name,
      loads,
    })
    emit(id, 2, 'reexports_check', {
      plugin_name: ApiKey.name,
      inject_list: ApiKey.inject,
      has_config: ApiKey.Config !== undefined,
      has_plain: typeof ApiKey.plainOptions === 'function',
      has_resolve: typeof ApiKey.resolveAdapterOptions === 'function',
    })
  } finally {
    globalThis.fetch = origFetch
  }
  console.log(`CASE_PASS|${id}`)
}

void [LlmRuntime, LlmError]
await case1()
await case2()
await case3()
await case4()
console.log('ALL_SPEC_PASS|4')
