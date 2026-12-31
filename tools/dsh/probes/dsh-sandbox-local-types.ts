// Type-check probe for PLAN-199 (`@deepseek-ai/dsh-sandbox-local`).
import {
  LocalSandboxProvider,
} from './rc/packages/sandbox/sandbox-local/src/index.ts'
import type {
  Config,
  SandboxInternals,
} from './rc/packages/sandbox/sandbox-local/src/index.ts'
import {
  bwrapProfileArgs,
  landlockProfileArgs,
  seatbeltProfileArgs,
} from './rc/packages/sandbox/sandbox-local/src/profiles.ts'

export type _Cfg = Config
export type _Int = SandboxInternals
export type _Prov = typeof LocalSandboxProvider
export type _Profiles = [typeof bwrapProfileArgs, typeof landlockProfileArgs, typeof seatbeltProfileArgs]
