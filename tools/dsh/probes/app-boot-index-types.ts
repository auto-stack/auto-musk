import { Context } from '@deepseek-ai/cordis'
import type { PatchOptions } from '@deepseek-ai/cordis-plugin-include'
import {
  FAIL_LOUD_RELEASE_TIMEOUT_MS,
  PROFILE_PATCH_FILENAME,
  PROFILES_DIR,
  PluginPackages,
  ProfileRuntimeResolution,
  StartupError,
  auditStartupEntries,
  boot,
  bundlePatchFiles,
  bundlePatchPaths,
  composeEntries,
  createRuntimeResolution,
  generateConfigSchema,
  initProfile,
  installFailLoud,
  loadEnv,
  loadLayeredEnv,
  loadOptionalPatches,
  loadOverlayPatches,
  loadProfile,
  loadProfileDirectory,
  mountRootInclude,
  readBundlePatches,
  readProfileManifest,
  readProfilePatches,
  readProfilePlugins,
  recomposeProfile,
  reconcileProfilePatches,
  reconcileProfilePlugins,
  removeLinkProjections,
  renderConfigDump,
  reportSkippedBundles,
  resolveBundleDir,
  resolveConfigPath,
  resolveProfileDir,
  resolveTelemetryPatch,
  sanitizeProfile,
  writeProfileBundles,
  writeProfileManifest,
  type ConfigDumpLayer,
  type ConfigSchemaDump,
  type FailLoudEvent,
  type FailLoudProcess,
  type LinkedRoot,
  type NativeConfigSchema,
  type PluginPackage,
  type PluginPackagesConfig,
  type Profile,
  type ProfileContext,
  type ProfileLayer,
  type ProfileManifest,
  type ProfilePluginDependency,
  type ProfilePluginInventory,
  type ProfilePluginLocation,
  type ProfilePluginReconciliation,
  type ProfilePnpmInvocation,
  type ProfileRecomposition,
  type ProfileRecompositionOptions,
  type RuntimeResolution,
  type RuntimeResolutionEntry,
  type RuntimeResolutionOptions,
  type SkippedBundle,
} from './rc/packages/boot/app-boot/src/index.ts'
import { collectConfigSchemas } from './rc/packages/boot/app-boot/src/config-schema/collect.ts'

const cfgPath: string = resolveConfigPath('cordis.yml', undefined, '/tmp')
const ctx = new Context()
const layer: ConfigDumpLayer = { label: 'base', patches: [] }
const profileManifest: ProfileManifest = { dsh: { profile: { bundles: ['@deepseek-ai/dsh-bundle-core'] } } }
const profileLayer: ProfileLayer = {
  packageName: 'core',
  packageDir: '/tmp/b',
  patchPaths: ['/tmp/b/cordis.yml'],
  patches: [],
}
const profile: Profile = {
  name: 'default',
  dir: '/tmp/p',
  layers: [profileLayer],
  patchPath: '/tmp/p/cordis.patch.yml',
  patches: [],
  skippedBundles: [] as SkippedBundle[],
}
const resOpts: RuntimeResolutionOptions = {
  installAnchor: '/tmp/package.json',
  profile,
}
const rrEntry: RuntimeResolutionEntry = {
  name: 'pkg',
  packageDir: '/tmp/pkg',
  version: '1.0.0',
  declarer: '@deepseek-ai/dsh-app',
  scope: 'installation',
}
const linkedRoot: LinkedRoot = { name: 'pkg', realPath: '/tmp/real' }
const rtRes: RuntimeResolution = {
  profilesDir: '/tmp/profiles',
  profileDir: '/tmp/profiles/default',
  localPackageNames: [],
  entries: [rrEntry],
  linkedRoots: [linkedRoot],
}
const ppCfg: PluginPackagesConfig = { resolution: rtRes }
const ppLoc: ProfilePluginLocation = { binName: 'dsh', profileDir: '/tmp/p', installAnchor: '/tmp/package.json' }
const ppDep: ProfilePluginDependency = { name: 'pkg', version: '1.0.0', bundle: true, enabled: true }
const ppInv: ProfilePluginInventory = { manifest: profileManifest, dependencies: [ppDep] }
const ppRec: ProfilePluginReconciliation = { plugins: ppInv, addedPlainDependencies: [] }
const pnpmInv: ProfilePnpmInvocation = { command: 'pnpm', args: ['install'], env: {} }
const pCtx: ProfileContext = {
  name: 'default',
  packageManager: pnpmInv,
  dir: '/tmp/p',
  patchPath: '/tmp/p/cordis.patch.yml',
  installAnchor: '/tmp/package.json',
  cwd: '/tmp',
  home: '/tmp/home',
  startedBundles: ['@deepseek-ai/dsh-bundle-core'],
  overlays: [],
  telemetryDisabledEnv: undefined,
}
const recompOpts: ProfileRecompositionOptions = { requiredIds: [], running: [] }
const recomp: ProfileRecomposition = { warnings: [] }
const failEvt: FailLoudEvent = 'unhandledRejection'
const failProc: FailLoudProcess = {
  stderr: { write: () => true },
  on: () => failProc,
  off: () => failProc,
  exit: () => undefined as never,
}
const unsub: () => void = installFailLoud('dsh', failProc)
unsub()

const startupErr = new StartupError('failed boot', [])
const telem: PatchOptions | undefined = resolveTelemetryPatch('1', true)
const pkgMeta: PluginPackage | undefined = undefined
const timeoutMs: number = FAIL_LOUD_RELEASE_TIMEOUT_MS
const dirName: string = PROFILES_DIR
const patchName: string = PROFILE_PATCH_FILENAME

// Negative compile-time type assertions
// @ts-expect-error binName must be string
loadEnv(123)
// @ts-expect-error snapshotMode expects string | undefined
resolveConfigPath('cordis.yml', 42)
// @ts-expect-error PluginPackagesConfig.resolution must be RuntimeResolution | undefined
const badCfg: PluginPackagesConfig = { resolution: 'not-resolution' }
// @ts-expect-error StartupError requires entries array
const badErr = new StartupError('x', 'not-array')

void cfgPath
void ctx
void layer
void resOpts
void rtRes
void ppCfg
void ppLoc
void ppDep
void ppInv
void ppRec
void pnpmInv
void pCtx
void recompOpts
void recomp
void failEvt
void startupErr
void telem
void pkgMeta
void timeoutMs
void dirName
void patchName
void badCfg
void badErr
void loadLayeredEnv
void recomposeProfile
void reconcileProfilePatches
void loadOptionalPatches
void loadOverlayPatches
void renderConfigDump
void mountRootInclude
void auditStartupEntries
void boot
void bundlePatchFiles
void bundlePatchPaths
void reportSkippedBundles
void resolveProfileDir
void initProfile
void removeLinkProjections
void createRuntimeResolution
void ProfileRuntimeResolution
void readProfileManifest
void writeProfileManifest
void resolveBundleDir
void loadProfileDirectory
void loadProfile
void composeEntries
void readProfilePlugins
void writeProfileBundles
void reconcileProfilePlugins
void sanitizeProfile
void readBundlePatches
void readProfilePatches
void PluginPackages
void collectConfigSchemas
void generateConfigSchema
export type _Checks = [ConfigSchemaDump, NativeConfigSchema]
