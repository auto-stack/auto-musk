import type { Context } from '@deepseek-ai/cordis'
import { apply, Config, inject, name } from './rc/packages/host/open-in-app/src/index.ts'
import { OPEN_IN_APP_CATALOG, PATH_TOKEN, type OpenInAppApp, type OpenInAppLaunch, type OpenInAppLocator } from './rc/packages/host/open-in-app/src/catalog.ts'
import { extractAppIcon, type OpenInAppIcon } from './rc/packages/host/open-in-app/src/icons.ts'
import { internals } from './rc/packages/host/open-in-app/src/internals.ts'
import {
  execCommand,
  expandCandidate,
  findDesktopEntry,
  launchResolved,
  parseDesktopEntry,
  parseRegistryDump,
  readWindowsRegistryView,
  resolveInternals,
  resolveLaunch,
  resolveOpenInAppApps,
  specFor,
  xdgDataDirectories,
} from './rc/packages/host/open-in-app/src/resolver.ts'
import {
  OPEN_IN_APP_APPS_PATH,
  OPEN_IN_APP_APPS_ROUTE,
  OPEN_IN_APP_ICON_PREFIX_PATH,
  OPEN_IN_APP_ICON_PREFIX_ROUTE,
  OPEN_IN_APP_OPEN_PATH,
  OPEN_IN_APP_OPEN_ROUTE,
  type OpenInAppAppsPayload,
  type OpenInAppOpenPayload,
} from './rc/packages/host/open-in-app/src/shared.ts'

export const _name: string = name
export const _inject: readonly string[] = inject
export const _cfg = Config
export const _apply: (ctx: Context, config: Config) => void = apply
export const _paths = {
  OPEN_IN_APP_APPS_PATH,
  OPEN_IN_APP_APPS_ROUTE,
  OPEN_IN_APP_ICON_PREFIX_PATH,
  OPEN_IN_APP_ICON_PREFIX_ROUTE,
  OPEN_IN_APP_OPEN_PATH,
  OPEN_IN_APP_OPEN_ROUTE,
  PATH_TOKEN,
}
export const _catalog: readonly OpenInAppApp[] = OPEN_IN_APP_CATALOG
export const _internals = internals
export const _fns = {
  extractAppIcon,
  execCommand,
  expandCandidate,
  findDesktopEntry,
  launchResolved,
  parseDesktopEntry,
  parseRegistryDump,
  readWindowsRegistryView,
  resolveInternals,
  resolveLaunch,
  resolveOpenInAppApps,
  specFor,
  xdgDataDirectories,
}
export type _Types = [OpenInAppLaunch, OpenInAppLocator, OpenInAppIcon, OpenInAppAppsPayload, OpenInAppOpenPayload]
