import BrowserUseRegistryDefault, { BrowserUseRegistry } from './rc/packages/browser-use/browser-use/src/index.ts'
import { BrowserUseProviderName } from './rc/packages/browser-use/browser-use/src/brand.ts'
import type { BrowserUseProviderName as BrowserUseProviderNameType } from './rc/packages/browser-use/browser-use/src/brand.ts'

export function checkSignatures(name: BrowserUseProviderNameType): void {
  const branded = BrowserUseProviderName('playwright-mcp')
  void [BrowserUseRegistryDefault, BrowserUseRegistry, branded, name]
}
