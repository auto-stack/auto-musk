// Type-only verification probe for PLAN-272 (`@deepseek-ai/dsh-host-frontend-static`).
import {
  Config,
  apply,
  inject,
  name,
  type Config as FrontendStaticConfig,
} from './rc/packages/host/frontend-static/src/index.ts'

export type CheckFrontendStaticTypes = [FrontendStaticConfig]
export { Config, apply, inject, name }
