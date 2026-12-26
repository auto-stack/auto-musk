import type { Context } from './rc/vendor/cordis/src/index.ts'
import { apply, inject, name } from './rc/packages/deliverables/deliverable-file-references/src/index.ts'

export const _name: string = name
export const _inject: readonly string[] = inject
export const _apply: (ctx: Context) => void = apply
