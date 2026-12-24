import type { Context } from '@deepseek-ai/cordis'
import TypertRegistry, {
  typertEndpoint,
  typertKey,
  typertPackageKey,
  type TypertContribution,
  type TypertFace,
  type TypertSchemaRecord,
} from './rc/packages/typert/registry/src/index.ts'
import { apply, inject } from './rc/packages/typert/registry/src/client/index.ts'

export type ProbeRegistry = TypertRegistry
export type ProbeContribution = TypertContribution
export type ProbeFace = TypertFace
export type ProbeSchemaRecord = TypertSchemaRecord
export type ProbeKey = typeof typertKey
export type ProbePkgKey = typeof typertPackageKey
export type ProbeEndpoint = typeof typertEndpoint
export type ProbeClientInject = typeof inject
export type ProbeClientApply = typeof apply

export function typeCheck(ctx: Context): void {
  apply(ctx)
}
