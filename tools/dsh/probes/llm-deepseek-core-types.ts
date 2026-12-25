import type { Context } from '@deepseek-ai/cordis'
import type { CredentialRef } from './rc/packages/credentials/credentials/src/index.ts'
import type { ImageAttachmentRef } from './rc/packages/attachment/attachment/src/index.ts'
import {
  Config,
  PUBLIC_BASE_URL,
  catalogModelFields,
  deepSeekConfigFields,
  isBuiltInCatalog,
  plainOptions,
  resolveAdapterOptions,
} from './rc/packages/llm/llm-deepseek/src/config.ts'
import type { Options, ResolvedDeepSeekOptions } from './rc/packages/llm/llm-deepseek/src/config.ts'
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
import { deepSeekImageTokens, deepSeekRequestImageDimensions } from './rc/packages/llm/llm-deepseek/src/image-tokens.ts'
import { catalogModelInfo, modelInfo } from './rc/packages/llm/llm-deepseek/src/model-info.ts'
import { DEFAULT_MODELS } from './rc/packages/llm/llm-deepseek/src/models.ts'
import {
  DEFAULT_LOW_DETAIL_IMAGE_PIXEL_BUDGET,
  DEFAULT_MAX_IMAGES_PER_REQUEST,
  DEFAULT_MAX_REQUEST_FILES_BYTES,
  DEFAULT_REQUEST_IMAGE_MAX_BYTES,
  REQUEST_IMAGE_MAX_DIMENSION,
  deepSeekImageRequestPricing,
  resolveRequestImageMaxBytes,
  resolveRequestImageTarget,
} from './rc/packages/llm/llm-deepseek/src/request-pricing.ts'
import type {
  DeepSeekAdapterOptions,
  DeepSeekCatalogModel,
  DeepSeekConnectionOptions,
  DeepSeekRequestAuth,
} from './rc/packages/llm/llm-deepseek/src/types.ts'
import type { WireBlock, WireInput, WireMessage, WireRequest } from './rc/packages/llm/llm-deepseek/src/wire-types.ts'

export function checkSignatures(
  ctx: Context,
  ref: CredentialRef,
  opts: Options,
  model: DeepSeekCatalogModel,
  source: ImageAttachmentRef,
  auth: DeepSeekRequestAuth,
  adapterOpts: DeepSeekAdapterOptions,
  wb: WireBlock,
  wi: WireInput,
  wm: WireMessage,
  wr: WireRequest,
): void {
  const pub: string = PUBLIC_BASE_URL
  const defs: number[] = [
    DEFAULT_STREAM_IDLE_TIMEOUT_MS,
    DEFAULT_CONTEXT_WINDOW,
    DEFAULT_MAX_TOKENS,
    DEFAULT_MAX_INLINE_REQUEST_IMAGE_BYTES,
    DEFAULT_IMAGE_OFFLOAD_BYTE_QUANTUM,
    DEFAULT_INLINE_IMAGE_OFFLOAD_BYTE_QUANTUM,
    DEFAULT_IMAGE_OFFLOAD_COUNT_QUANTUM,
    DEFAULT_FILE_EXPIRY_SECONDS,
    DEFAULT_FILE_REFRESH_MARGIN_SECONDS,
    DEFAULT_FILE_QUOTA_CLEANUP_BATCH,
    DEFAULT_FILES_API_TIMEOUT_MS,
    DEFAULT_MAX_REQUEST_FILES_BYTES,
    DEFAULT_MAX_IMAGES_PER_REQUEST,
    DEFAULT_LOW_DETAIL_IMAGE_PIXEL_BUDGET,
    DEFAULT_REQUEST_IMAGE_MAX_BYTES,
    REQUEST_IMAGE_MAX_DIMENSION,
  ]
  const resolved: ResolvedDeepSeekOptions = resolveAdapterOptions(opts)
  const conn: DeepSeekConnectionOptions = resolved
  const parsed = plainOptions(Config({}))
  const builtIn: boolean = isBuiltInCatalog(DEFAULT_MODELS)
  const cInfo = catalogModelInfo('p', model)
  const mInfo = modelInfo(conn, 'p', model.id)
  const toks: number = deepSeekImageTokens(800, 800)
  const dims = deepSeekRequestImageDimensions(800, 800)
  const mb: number = resolveRequestImageMaxBytes(model)
  const tgt = resolveRequestImageTarget(model, source)
  const pr = deepSeekImageRequestPricing(conn, model.id)
  const p1: Promise<string | undefined> = resolveDeepSeekApiKey(ctx, ref)
  const p2: Promise<boolean> = deepSeekApiKeyConfigured(ctx, ref)
  const p3: Promise<string | undefined> = resolveDeepSeekAccountToken(ctx, pub)
  const p4: Promise<void> = rejectDeepSeekAccountToken(ctx, 't')
  void [
    pub, defs, parsed, builtIn, cInfo, mInfo, toks, dims, mb, tgt, pr,
    catalogModelFields, deepSeekConfigFields, p1, p2, p3, p4,
    auth, adapterOpts, wb, wi, wm, wr,
  ]
}
