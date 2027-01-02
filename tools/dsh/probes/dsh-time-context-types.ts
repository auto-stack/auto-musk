import type { Context } from '@deepseek-ai/cordis'
import { apply, Config, inject, name } from './rc/packages/context/time-context/src/index.ts'
import {
  type BrowserTimeZoneContext,
  deriveBrowserTimeZoneContext,
  renderBrowserTimeZoneContext,
  reportedBrowserTimeZone,
} from './rc/packages/context/time-context/src/request-zone.ts'
import { createTimestampFormatter, formatTimestamp } from './rc/packages/context/time-context/src/timestamp.ts'

export const _name: string = name
export const _inject: readonly string[] = inject
export const _cfg = Config
export const _apply: (ctx: Context, config: Config) => Promise<void> = apply
export type _Btz = BrowserTimeZoneContext
export const _helpers = {
  deriveBrowserTimeZoneContext,
  renderBrowserTimeZoneContext,
  reportedBrowserTimeZone,
  createTimestampFormatter,
  formatTimestamp,
}
