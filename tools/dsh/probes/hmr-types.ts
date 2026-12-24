import type { Context } from '@deepseek-ai/cordis'
import Hmr from './rc/vendor/hmr/src/index.ts'
import { handleError } from './rc/vendor/hmr/src/error.ts'

export type ProbeHmr = Hmr
export type ProbeHandleError = typeof handleError
export type ProbeConfig = Hmr.Config

export function typeCheck(ctx: Context): void {
  handleError(ctx, new Error('x'))
}
