import { Context } from '@deepseek-ai/cordis'
import type { PatchOptions } from '@deepseek-ai/cordis-plugin-include'
import type { EntryOptions } from '@deepseek-ai/cordis-plugin-loader'
import { prepareProfileEntries, prepareProfilePatches } from './rc/packages/boot/app-boot/src/compatibility-preflight.ts'
import { readPluginMeta, resolvePluginResource } from './rc/packages/boot/app-boot/src/package-meta.ts'
import { realModuleDirectory, realModuleFile } from './rc/packages/boot/app-boot/src/profile-resolution/legacy-links.ts'
import {
  ResolutionRestartRequired,
  barePackageName,
  installRuntimeInterception,
  registerWorkerResolution,
  type RuntimeInterception,
} from './rc/packages/boot/app-boot/src/profile-resolution/resolver.ts'
import type { RuntimeResolution } from './rc/packages/boot/app-boot/src/profile.ts'

const modDir: string = realModuleDirectory('/tmp')
const modFile: string = realModuleFile('/tmp/index.js')
const pkgName: string | undefined = barePackageName('@scope/pkg/sub')
const err: ResolutionRestartRequired = new ResolutionRestartRequired('restart')
const res: RuntimeResolution = {
  profilesDir: '/profiles',
  profileDir: '/profiles/default',
  localPackageNames: [],
  entries: [],
  linkedRoots: [],
}
const interception: RuntimeInterception = installRuntimeInterception(res)
const dirHit: string | undefined = interception.packageDir('pkg', 'file:///profiles/default/entry.mjs')
interception.replace(res)
interception.dispose()
const stopWorker: () => void = registerWorkerResolution(res)
stopWorker()
const resPath: string = resolvePluginResource('pkg/package.json', 'file:///profiles/default/entry.mjs')
const meta = readPluginMeta('pkg', 'file:///profiles/default/entry.mjs')
const ctx = new Context()
const entries: EntryOptions[] = prepareProfileEntries(ctx, [], 'file:///profiles/default/entry.mjs', 'dsh')
const patches: PatchOptions[] = prepareProfilePatches(ctx, [], 'file:///profiles/default/entry.mjs', 'dsh')

if (!modDir || !modFile || !err.message || (pkgName === undefined && dirHit === undefined && resPath === '' && meta === undefined && entries.length === 0 && patches.length === 0)) {
  throw new Error('app-boot-resolution type probe unreachable')
}
