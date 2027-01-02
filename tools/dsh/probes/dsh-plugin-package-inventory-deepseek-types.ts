// Type-only verification probe for PLAN-274 (`@deepseek-ai/dsh-plugin-package-inventory-deepseek`).
import {
  Config,
  apply,
  inject,
  name,
  type Config as PluginPkgInvConfig,
  type DeepSeekPluginPackageIdentity,
  type DeepSeekPluginPackageInventoryExtension,
} from './rc/packages/llm/plugin-package-inventory-deepseek/src/index.ts'

export type CheckPluginPkgInvTypes = [
  PluginPkgInvConfig,
  DeepSeekPluginPackageIdentity,
  DeepSeekPluginPackageInventoryExtension,
]
export { Config, apply, inject, name }
