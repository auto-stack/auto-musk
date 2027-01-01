// Type-only verification probe for PLAN-258 (`@deepseek-ai/dsh-typert-loader`).
import {
  TYPERT_HOST_EXPORT,
  name,
  inject,
  Config,
  validateTypertManifest,
  apply,
  type Config as TypertLoaderConfig,
} from './rc/packages/typert/loader/src/index.ts'

export type CheckTypertLoaderTypes = [TypertLoaderConfig]
export { TYPERT_HOST_EXPORT, name, inject, Config, validateTypertManifest, apply }
