import type { Context } from './rc/vendor/cordis/src/index.ts'
import {
  apply,
  Config,
  inject,
  name,
  PERSONA_PREFIX_SECTION,
  PERSONA_SUFFIX_SECTION,
} from './rc/packages/preset/persona/src/index.ts'

export const _name: string = name
export const _inject: readonly string[] = inject
export const _prefix: string = PERSONA_PREFIX_SECTION
export const _suffix: string = PERSONA_SUFFIX_SECTION
export const _cfg = Config
export const _apply: (ctx: Context, config: Config) => void = apply
