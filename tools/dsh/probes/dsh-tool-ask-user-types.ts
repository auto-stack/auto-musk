import type { Context } from './rc/vendor/cordis/src/index.ts'
import { apply, Config, inject, name } from './rc/packages/interaction/tool-ask-user/src/index.ts'

export const _name: string = name
export const _inject: readonly string[] = inject
export const _cfg = Config
export const _apply: (ctx: Context, config?: Config) => void = apply
