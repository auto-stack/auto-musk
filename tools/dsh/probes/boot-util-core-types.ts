import { Context } from '@deepseek-ai/cordis'
import { brandNumber, brandString, type Branded, type BrandedNumber } from '@deepseek-ai/dsh-brand'
import {
  createLaunchEnvironmentSnapshot,
  DSH_LAUNCH_ENVIRONMENT_KEY,
  launchedThroughSsh,
  launchEnvironmentOf,
  type LaunchEnvironmentEntry,
  type LaunchEnvironmentLayerInput,
  type LaunchEnvironmentSnapshot,
  type LaunchEnvironmentSource,
} from '@deepseek-ai/dsh-launch-environment'
import {
  DEFAULT_PROFILE_BUNDLES,
  EXPERIMENTAL_BUNDLES,
  EXTENSION_BUNDLES,
  HIDDEN_BUNDLES,
  INSTALLATION_OWNED_PROFILE_TUPLES,
  MORE_BUNDLES,
  OFFICIAL_ON_DEMAND_CATALOG,
  ON_DEMAND_BUNDLES,
  OPTIONAL_BUNDLES,
  PROFILE_TEMPLATES,
  PROTECTED_PLUGINS,
  RETIRED_BUNDLES,
  type OfficialBundleCatalogEntry,
  type ProfileTemplate,
} from '@deepseek-ai/dsh-official-bundles'
import type {
  DshBundleManifest,
  DshClientManifest,
  DshEnginesManifest,
  DshManifest,
  DshPackageManifest,
  DshProfileManifest,
  LocalizedText,
  PluginLocalizedMeta,
} from '@deepseek-ai/dsh-package-manifest'

type SessionId = Branded<'SessionId'>
type Seq = BrandedNumber<'Seq'>

const sid: SessionId = brandString<SessionId>('s1')
const seq: Seq = brandNumber<Seq>(7)

const layer: LaunchEnvironmentLayerInput = {
  source: 'process',
  values: { FOO: 'bar' },
}
const snap: LaunchEnvironmentSnapshot = createLaunchEnvironmentSnapshot([layer])
const entry: LaunchEnvironmentEntry | undefined = snap.get('FOO')
const ctx = new Context()
ctx.provide(DSH_LAUNCH_ENVIRONMENT_KEY, snap)
const ctxSnap: LaunchEnvironmentSnapshot | undefined = ctx.launchEnvironment
const fromCtx = launchEnvironmentOf(ctx)
const isSsh: boolean = launchedThroughSsh(fromCtx)

const bundle: DshBundleManifest = { patch: './patch.yml', platforms: ['win32'], listedByDefault: true }
const client: DshClientManifest = { platform: 'web', inject: ['logger'], immediately: true, external: ['pkg/client'] }
const profile: DshProfileManifest = { bundles: [...DEFAULT_PROFILE_BUNDLES] }
const engines: DshEnginesManifest = { dsh: '^0.2.2', node: '>=22' }
const text: LocalizedText = { en: 'Hi', zh: '你好' }
const meta: PluginLocalizedMeta = { title: text, description: 'Desc' }
const dsh: DshManifest = { manifestVersion: 1, bundle, profile, client }
const pkg: DshPackageManifest = { name: 'p', version: '0.1.0', engines, dsh }
const tpl: ProfileTemplate = PROFILE_TEMPLATES.headless
const cat: readonly OfficialBundleCatalogEntry[] = OFFICIAL_ON_DEMAND_CATALOG

const _used = [
  sid,
  seq,
  entry,
  ctxSnap,
  isSsh,
  meta,
  pkg,
  tpl,
  cat,
  INSTALLATION_OWNED_PROFILE_TUPLES,
  RETIRED_BUNDLES,
  OPTIONAL_BUNDLES,
  ON_DEMAND_BUNDLES,
  PROTECTED_PLUGINS,
  HIDDEN_BUNDLES,
  EXTENSION_BUNDLES,
  MORE_BUNDLES,
  EXPERIMENTAL_BUNDLES,
]
void _used

export type { LaunchEnvironmentSource, OfficialBundleCatalogEntry, DshPackageManifest, SessionId, Seq }
