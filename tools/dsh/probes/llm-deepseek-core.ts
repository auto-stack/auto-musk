import { Context } from '@deepseek-ai/cordis'
import { AttachmentId } from './rc/packages/attachment/attachment/src/index.ts'
import { credentialRef } from './rc/packages/credentials/credentials/src/index.ts'
import { createLaunchEnvironmentSnapshot, DSH_LAUNCH_ENVIRONMENT_KEY } from './rc/packages/util/launch-environment/src/index.ts'
import {
  PUBLIC_BASE_URL,
  isBuiltInCatalog,
  resolveAdapterOptions,
} from './rc/packages/llm/llm-deepseek/src/config.ts'
import {
  deepSeekApiKeyConfigured,
  rejectDeepSeekAccountToken,
  resolveDeepSeekAccountToken,
  resolveDeepSeekApiKey,
} from './rc/packages/llm/llm-deepseek/src/credential.ts'
import {
  DEFAULT_CONTEXT_WINDOW,
  DEFAULT_FILE_EXPIRY_SECONDS,
  DEFAULT_FILE_QUOTA_CLEANUP_BATCH,
  DEFAULT_FILE_REFRESH_MARGIN_SECONDS,
  DEFAULT_FILES_API_TIMEOUT_MS,
  DEFAULT_IMAGE_OFFLOAD_BYTE_QUANTUM,
  DEFAULT_IMAGE_OFFLOAD_COUNT_QUANTUM,
  DEFAULT_INLINE_IMAGE_OFFLOAD_BYTE_QUANTUM,
  DEFAULT_MAX_INLINE_REQUEST_IMAGE_BYTES,
  DEFAULT_MAX_TOKENS,
  DEFAULT_STREAM_IDLE_TIMEOUT_MS,
} from './rc/packages/llm/llm-deepseek/src/defaults.ts'
import {
  deepSeekImageTokens,
  deepSeekRequestImageDimensions,
} from './rc/packages/llm/llm-deepseek/src/image-tokens.ts'
import {
  catalogModelInfo,
  modelInfo,
} from './rc/packages/llm/llm-deepseek/src/model-info.ts'
import { DEFAULT_MODELS } from './rc/packages/llm/llm-deepseek/src/models.ts'
import {
  DEFAULT_LOW_DETAIL_IMAGE_PIXEL_BUDGET,
  DEFAULT_MAX_IMAGES_PER_REQUEST,
  DEFAULT_MAX_REQUEST_FILES_BYTES,
  DEFAULT_REQUEST_IMAGE_MAX_BYTES,
  REQUEST_IMAGE_MAX_DIMENSION,
  deepSeekImageRequestPricing,
  resolveRequestImageTarget,
} from './rc/packages/llm/llm-deepseek/src/request-pricing.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function errMsg(fn: () => unknown): string {
  try {
    fn()
    return ''
  } catch (err) {
    return (err as Error).message
  }
}

async function case1(): Promise<void> {
  const id = 'case_1_v01_defaults_models_and_config'
  const resolved = resolveAdapterOptions({})
  const customModels = [{ ...resolved.models[0]!, contextWindow: 524_288 }, resolved.models[1]!]
  emit(id, 1, 'defaults_and_builtin_catalog', {
    public_base_url: PUBLIC_BASE_URL,
    stream_idle: DEFAULT_STREAM_IDLE_TIMEOUT_MS,
    ctx_window: DEFAULT_CONTEXT_WINDOW,
    max_tokens: DEFAULT_MAX_TOKENS,
    max_inline_bytes: DEFAULT_MAX_INLINE_REQUEST_IMAGE_BYTES,
    offload_byte_q: DEFAULT_IMAGE_OFFLOAD_BYTE_QUANTUM,
    inline_offload_q: DEFAULT_INLINE_IMAGE_OFFLOAD_BYTE_QUANTUM,
    offload_count_q: DEFAULT_IMAGE_OFFLOAD_COUNT_QUANTUM,
    file_expiry: DEFAULT_FILE_EXPIRY_SECONDS,
    file_refresh: DEFAULT_FILE_REFRESH_MARGIN_SECONDS,
    file_batch: DEFAULT_FILE_QUOTA_CLEANUP_BATCH,
    files_timeout: DEFAULT_FILES_API_TIMEOUT_MS,
    model_ids: DEFAULT_MODELS.map(m => m.id),
    builtin_default: isBuiltInCatalog(resolved.models),
    builtin_cloned: isBuiltInCatalog(resolveAdapterOptions({ models: structuredClone(DEFAULT_MODELS) }).models),
    builtin_custom: isBuiltInCatalog(customModels),
    builtin_empty: isBuiltInCatalog([]),
  })

  const env = createLaunchEnvironmentSnapshot([
    { source: 'process', values: { DEEPSEEK_BASE_URL: 'https://gw.example/anthropic' } },
  ])
  const envResolved = resolveAdapterOptions({}, env)
  emit(id, 2, 'config_resolution_and_validation', {
    env_base_url: envResolved.baseURL,
    err_protocol: errMsg(() => resolveAdapterOptions({ protocol: 'x' } as never)),
    err_thinking_off: errMsg(() => resolveAdapterOptions({ thinking: 'disabled', reasoningEffort: 'high' })),
    err_image_detail: errMsg(() => resolveAdapterOptions({ models: [{ id: 'm', imageDetail: 'high' }] as never })),
    err_offload_gt_max: errMsg(() => resolveAdapterOptions({ maxRequestFilesBytes: 100, imageOffloadByteQuantum: 101 })),
    err_refresh_ge_exp: errMsg(() => resolveAdapterOptions({ fileExpiresAfterSeconds: 3600, fileRefreshMarginSeconds: 3600 })),
    err_base_query: errMsg(() => resolveAdapterOptions({ baseURL: 'https://api.deepseek.com/anthropic?x=1' })),
    err_base_cred: errMsg(() => resolveAdapterOptions({ baseURL: 'https://u:p@api.deepseek.com/anthropic' })),
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_model_info_and_credentials'
  const conn = resolveAdapterOptions({})
  const disabledConn = resolveAdapterOptions({ thinking: 'disabled', reasoningEffort: 'off' })
  const lowConn = resolveAdapterOptions({ reasoningEffort: 'low' })
  const minInfo = catalogModelInfo('deepseek-official', { id: 'embedded-model' })
  const badgedInfo = catalogModelInfo(
    'deepseek-official',
    { id: 'deepseek-flash', name: 'DeepSeek-V4.1-Flash' },
    { text: '1017', tone: 'info' },
  )
  const flashInfo = modelInfo(conn, 'deepseek', 'deepseek-flash')
  const unlistedInfo = modelInfo(conn, 'deepseek', 'unlisted-model')
  const disInfo = modelInfo(disabledConn, 'deepseek', 'deepseek-flash')
  const lowInfo = modelInfo(lowConn, 'deepseek', 'deepseek-v4-pro')

  emit(id, 1, 'catalog_and_model_info', {
    min_mods: minInfo.inputModalities,
    min_name: minInfo.name,
    badge_text: badgedInfo.badge?.text,
    flash_mods: flashInfo.inputModalities,
    flash_spu: flashInfo.systemPromptUpdate,
    flash_tu: flashInfo.toolUpdate,
    flash_def_eff: flashInfo.reasoning.defaultEffort,
    flash_eff_count: flashInfo.reasoning.efforts.length,
    unlisted_mods: unlistedInfo.inputModalities,
    dis_def_eff: disInfo.reasoning.defaultEffort,
    dis_eff_count: disInfo.reasoning.efforts.length,
    low_def_eff: lowInfo.reasoning.defaultEffort,
  })

  const ref = credentialRef('TEST_DEEPSEEK_KEY')
  const ctxEnv = new Context()
  ctxEnv.provide(DSH_LAUNCH_ENVIRONMENT_KEY, createLaunchEnvironmentSnapshot([
    { source: 'process', values: { [ref]: '  valid-key  ' } },
  ]))
  const envKey = await resolveDeepSeekApiKey(ctxEnv, ref)
  const envCfg = await deepSeekApiKeyConfigured(ctxEnv, ref)
  await ctxEnv.fiber.dispose()

  const ctxBad = new Context()
  ctxBad.provide(DSH_LAUNCH_ENVIRONMENT_KEY, createLaunchEnvironmentSnapshot([
    { source: 'process', values: { [ref]: 'bad key' } },
  ]))
  let badCode = ''
  try {
    await resolveDeepSeekApiKey(ctxBad, ref)
  } catch (err) {
    badCode = (err as { code?: string }).code ?? ''
  }
  await ctxBad.fiber.dispose()

  const ctxCred = new Context()
  ctxCred.provide(DSH_LAUNCH_ENVIRONMENT_KEY, createLaunchEnvironmentSnapshot([
    { source: 'process', values: { [ref]: 'ambient-key' } },
  ]))
  ctxCred.provide('credentials', {
    resolve: async () => undefined,
    describe: async () => ({ configured: false }),
  } as never)
  const authKey = await resolveDeepSeekApiKey(ctxCred, ref)
  const authCfg = await deepSeekApiKeyConfigured(ctxCred, ref)
  ctxCred.provide('deepseekAccount', {
    resolveToken: async (ep: string) => `tok:${ep}`,
    rejectToken: async () => { throw new Error('storage failed') },
  } as never)
  const acctTok = await resolveDeepSeekAccountToken(ctxCred, 'https://allowed.test')
  const rejRes = await rejectDeepSeekAccountToken(ctxCred, 'old-token')
  await ctxCred.fiber.dispose()

  emit(id, 2, 'credential_resolution', {
    env_key: envKey,
    env_cfg: envCfg,
    bad_code: badCode,
    auth_key_undef: authKey === undefined,
    auth_cfg: authCfg,
    acct_tok: acctTok,
    rej_undef: rejRes === undefined,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_image_tokens_calculator'
  emit(id, 1, 'token_counts_matrix', {
    t_100_100: deepSeekImageTokens(100, 100),
    t_544_544: deepSeekImageTokens(544, 544),
    t_640_480: deepSeekImageTokens(640, 480),
    t_800_800: deepSeekImageTokens(800, 800),
    t_1920_1080: deepSeekImageTokens(1920, 1080),
    t_5000_5000: deepSeekImageTokens(5000, 5000),
    t_9000_1: deepSeekImageTokens(9000, 1),
    t_1_9000: deepSeekImageTokens(1, 9000),
    t_12_1123: deepSeekImageTokens(12, 1123),
    t_89_2076: deepSeekImageTokens(89, 2076),
  })

  emit(id, 2, 'request_image_dimensions_matrix', {
    d_800_800: deepSeekRequestImageDimensions(800, 800),
    d_1224_1429: deepSeekRequestImageDimensions(1224, 1429),
    d_1224_1429_src_tok: deepSeekImageTokens(1224, 1429),
    d_1224_1429_sent_tok: deepSeekImageTokens(1187, 1386),
    d_1303_1303: deepSeekRequestImageDimensions(1303, 1303),
    d_2048_1024: deepSeekRequestImageDimensions(2048, 1024),
    d_3840_2160: deepSeekRequestImageDimensions(3840, 2160),
    d_1080_2400: deepSeekRequestImageDimensions(1080, 2400),
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_request_pricing_and_targets'
  const visionModel = { id: 'vision', inputModalities: ['text' as const, 'image' as const] }
  const lowModel = { ...visionModel, imagePixelBudget: 'low' as const }
  const customModel = { ...visionModel, imagePixelBudget: 640_000, imageMaxBytes: 50_000 }
  emit(id, 1, 'request_targets', {
    def_max_req_files: DEFAULT_MAX_REQUEST_FILES_BYTES,
    def_max_imgs_req: DEFAULT_MAX_IMAGES_PER_REQUEST,
    def_low_budget: DEFAULT_LOW_DETAIL_IMAGE_PIXEL_BUDGET,
    def_req_max_bytes: DEFAULT_REQUEST_IMAGE_MAX_BYTES,
    max_dim: REQUEST_IMAGE_MAX_DIMENSION,
    t_default: resolveRequestImageTarget(visionModel, { width: 1920, height: 1080 }),
    t_cap_wide: resolveRequestImageTarget(visionModel, { width: 8192, height: 1 }),
    t_cap_tall: resolveRequestImageTarget(visionModel, { width: 1, height: 8192 }),
    t_low: resolveRequestImageTarget(lowModel, { width: 4096, height: 4096 }),
    t_custom: resolveRequestImageTarget(customModel, { width: 4096, height: 4096 }),
  })

  const conn = resolveAdapterOptions({ models: [visionModel, { id: 'text-only' }] })
  const imgRef = {
    attachmentId: AttachmentId('sha256:photo000'),
    mediaType: 'image/png' as const,
    bytes: 1024,
    width: 1920,
    height: 1080,
    name: 'photo',
  }
  const smallRef = {
    attachmentId: AttachmentId('sha256:first000'),
    mediaType: 'image/png' as const,
    bytes: 1024,
    width: 800,
    height: 800,
    name: 'first',
  }
  const access = { readonlyPath: '/world/attachments/photo.png' }
  const pUnlisted = deepSeekImageRequestPricing(conn, 'unlisted').priceImages([{ type: 'image', attachment: imgRef }])
  const pTextOnly = deepSeekImageRequestPricing(conn, 'text-only').priceImages([{ type: 'image', attachment: imgRef }])
  const pVision = deepSeekImageRequestPricing(conn, 'vision', () => access).priceImages([
    { type: 'image', attachment: smallRef, offloaded: true },
    { type: 'image', attachment: imgRef },
  ])
  emit(id, 2, 'request_image_pricing', {
    unlisted: pUnlisted[0],
    text_only: pTextOnly[0],
    offloaded: pVision[0],
    retained: pVision[1],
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
