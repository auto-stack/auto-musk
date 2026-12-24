import type { Context } from '@deepseek-ai/cordis'
import { handleError } from './rc/packages/boot/hmr/src/error.ts'
import { ModuleFiles } from './rc/packages/boot/hmr/src/module-files.ts'
import { PackageManifests } from './rc/packages/boot/hmr/src/package-manifest.ts'
import { watchConfig } from './rc/packages/boot/hmr/src/watch-config.ts'

export type ProbeHandleError = typeof handleError
export type ProbeModuleFiles = ModuleFiles
export type ProbePackageManifests = PackageManifests
export type ProbeWatchConfig = typeof watchConfig

export function typeCheck(ctx: Context): void {
  handleError(ctx, new Error('x'))
  void new ModuleFiles().now()
  new PackageManifests().dispose()
}
