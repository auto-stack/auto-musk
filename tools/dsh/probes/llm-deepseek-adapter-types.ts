import type { Context } from './rc/vendor/cordis/src/index.ts'
import type { AnonymousUserId } from './rc/packages/identity/anonymous-user-id/src/index.ts'
import {
  DEFAULT_MAX_TOKENS,
  DeepSeekAdapter,
  DeepSeekFileId,
  ModelListingCache,
  PUBLIC_BASE_URL,
  createModelListingCache,
  registerDeepSeekProvider,
  resolveListedCatalog,
} from './rc/packages/llm/llm-deepseek/src/index.ts'
import type {
  DeepSeekAdapterOptions,
  DeepSeekCatalogModel,
  DeepSeekConnectionOptions,
  DeepSeekRequestAuth,
  Options,
  RequestDefaults,
  ResolvedDeepSeekOptions,
} from './rc/packages/llm/llm-deepseek/src/index.ts'

export function checkSignatures(
  ctx: Context,
  deps: DeepSeekAdapterOptions,
  rawOpts: Options,
  defaults: RequestDefaults,
  resolved: ResolvedDeepSeekOptions,
  conn: DeepSeekConnectionOptions,
  auth: DeepSeekRequestAuth,
  catalogModel: DeepSeekCatalogModel,
  uid: AnonymousUserId,
): void {
  const adapter = new DeepSeekAdapter(deps)
  registerDeepSeekProvider(ctx, 'deepseek-official', {
    options: () => conn,
    resolveAuth: async () => auth,
  })
  const cache = createModelListingCache(ctx, 'test', 'deepseek-official', {
    settings: () => ({ url: 'https://api.example/models', timeoutMs: 1000, maxAgeMs: 0 }),
    credential: async () => undefined,
    load: async () => ({ entries: [], skipped: 0 }),
  })
  void [
    adapter,
    cache,
    ModelListingCache,
    PUBLIC_BASE_URL,
    DEFAULT_MAX_TOKENS,
    resolveListedCatalog,
    DeepSeekFileId,
    rawOpts,
    defaults,
    resolved,
    catalogModel,
    uid,
  ]
}
