import type { ListingSettings } from './rc/packages/llm/llm-deepseek/src/listing-config.ts'
import {
  DEFAULT_MODELS_MAX_AGE_MS,
  DEFAULT_MODELS_TIMEOUT_MS,
  modelListingConfigFields,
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

export function checkSignatures(
  settings: ListingSettings,
  signal: AbortSignal,
): void {
  const fields = modelListingConfigFields
  const timing = resolveListingTiming({ modelsTimeoutMs: 1000, modelsMaxAgeMs: 0 }, 'test')
  const url: string = modelListingURL('https://api.deepseek.com/anthropic')
  const parsed = parseModelListing({ data: [{ id: 'm1', api_capabilities: { anthropic_messages: {} } }] })
  const req = requestModelListing(url, {}, signal)
  const cache = new ModelListingCache({
    settings: () => settings,
    credential: async () => undefined,
    load: async () => parsed,
    now: () => 0,
    info: () => {},
    warn: () => {},
    changed: () => {},
  })
  const cat = resolveListedCatalog({
    listing: parsed.entries,
    supported: [{ id: 'm1' }],
    overrides: {},
    routeMaxTokens: 4096,
    clientVersion: '1.0.0',
  })
  refuseListedModel('m1', cat.refusals.get('m1'))
  void [DEFAULT_MODELS_TIMEOUT_MS, DEFAULT_MODELS_MAX_AGE_MS, MAX_BADGE_TEXT_LENGTH, LISTING_TIMEOUT, fields, timing, req, cache]
}
