import { Context } from '@deepseek-ai/cordis'
import { assertBundlePlatform, UnsupportedBundlePlatformError } from './rc/packages/boot/app-boot/src/bundle-platform.ts'
import {
  evaluatePluginCompatibility,
  getDshRuntimeVersion,
  pluginCompatibilityWarning,
  type PluginCompatibility,
} from './rc/packages/boot/app-boot/src/plugin-compatibility.ts'
import {
  PROFILE_COMPATIBILITY_FILENAME,
  isExactPluginVersion,
  validatePluginVersionExemption,
  readProfileCompatibility,
  readProfileVersionExemptions,
  setProfileVersionExemption,
  type ProfileCompatibility,
} from './rc/packages/boot/app-boot/src/profile-compatibility.ts'
import {
  captureStartupComposition,
  type StartupPluginState,
  type StartupServiceState,
  type StartupCompositionDiagnostic,
} from './rc/packages/boot/app-boot/src/startup-diagnostics.ts'

assertBundlePlatform(['darwin', 'wsl'], 'linux', { env: {}, osRelease: 'microsoft-standard' })
const bpErr = new UnsupportedBundlePlatformError(['darwin'], 'linux')
const bpName: string = bpErr.name
const bpMsg: string = bpErr.message

const rv: string = getDshRuntimeVersion()
const compat: PluginCompatibility | undefined = evaluatePluginCompatibility({}, {}, rv)
const warn: string = compat ? pluginCompatibilityWarning(compat) : ''

const fname: string = PROFILE_COMPATIBILITY_FILENAME
const exact: boolean = isExactPluginVersion('1.2.3')
validatePluginVersionExemption('plugin@1.2.3', '1.2.3')
const pc: ProfileCompatibility = readProfileCompatibility('/tmp/profile')
const ex: Record<string, string[]> = readProfileVersionExemptions('/tmp/profile')
const setP: Promise<void> = setProfileVersionExemption('/tmp/profile', 'plugin@1.2.3', rv, true, true)

const ctx = new Context()
const diag: StartupCompositionDiagnostic = captureStartupComposition(ctx)
const p0: StartupPluginState | undefined = diag.plugins[0]
const s0: StartupServiceState | undefined = diag.services[0]

void [bpName, bpMsg, warn, fname, exact, pc, ex, setP, p0, s0]

// @ts-expect-error platform must be string, not number
assertBundlePlatform(['linux'], 42)
// @ts-expect-error enabled must be boolean, not string
void setProfileVersionExemption('/tmp/profile', 'plugin@1.2.3', rv, 'yes', true)
