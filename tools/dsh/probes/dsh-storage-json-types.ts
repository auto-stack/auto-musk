import type { Context } from './rc/vendor/cordis/src/index.ts'
import { apply, Config, inject, JsonStorageBackend, name } from './rc/packages/storage/storage-json/src/index.ts'

export const _name: string = name
export const _inject: readonly string[] = inject
export const _cfg = Config
export const _ctor = JsonStorageBackend
export const _apply: (ctx: Context, config: Config) => void = apply
