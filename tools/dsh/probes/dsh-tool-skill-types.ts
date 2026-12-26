import type { Context } from './rc/vendor/cordis/src/index.ts'
import type { MessageSourceMap } from './rc/packages/llm/llm/src/index.ts'
import { apply, Config, inject, name, type SkillCatalogSource } from './rc/packages/skill/tool-skill/src/index.ts'

export const _name: string = name
export const _inject: readonly string[] = inject
export const _cfg = Config
export const _apply: (ctx: Context, config?: Config) => void = apply
export type _SkillCatalogSource = SkillCatalogSource
export type _AugmentedSource = MessageSourceMap['skill-catalog']
