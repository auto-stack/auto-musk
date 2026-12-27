// Type-level probe for PLAN-153 (`@deepseek-ai/dsh-plugin-market-index`).
import {
  MAX_INLINE_ICON_BYTES,
  MarketIndexError,
  marketInstallTarget,
  parseMarketIndex,
} from '@deepseek-ai/dsh-plugin-market-index'
import type {
  MarketDeclaration,
  MarketEngines,
  MarketIndex,
  MarketIndexMetadata,
  MarketInstallTarget,
  MarketPlugin,
  MarketPluginMetadata,
  MarketRepository,
  MarketSortKeyDeclaration,
  MarketSource,
  MarketVersion,
} from '@deepseek-ai/dsh-plugin-market-index'

const _max: number = MAX_INLINE_ICON_BYTES
const _err: MarketIndexError = new MarketIndexError('$', 'bad')
type _Check = [
  typeof parseMarketIndex,
  typeof marketInstallTarget,
  MarketDeclaration,
  MarketSortKeyDeclaration,
  MarketIndexMetadata,
  MarketPluginMetadata,
  MarketRepository,
  MarketSource,
  MarketEngines,
  MarketVersion,
  MarketPlugin,
  MarketIndex,
  MarketInstallTarget,
]
void _max; void _err
export type { _Check }
