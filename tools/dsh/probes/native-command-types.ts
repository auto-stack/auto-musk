import {
  canOpenNativePath,
  desktopApplicationIcon,
  desktopDataDirectories,
  desktopEntryFields,
  isWsl,
  nativeFileApplications,
  nativeFileManager,
  openNativeAssociatedPath,
  openNativeFileApplication,
  openNativePath,
  openNativeTextFile,
  revealNativePath,
  runNativeCommand,
  type HostEnvironmentFacts,
  type NativeCommandRunner,
  type NativeFileApplication,
  type NativeFileManager,
  type PathOpenerInternals,
  type PathOpenerRunner,
} from '@deepseek-ai/dsh-native-command'

const runner: NativeCommandRunner = runNativeCommand
const openerRunner: PathOpenerRunner = runner
const facts: HostEnvironmentFacts = { platform: 'linux', osRelease: 'microsoft-standard', env: {} }
const wslOk: boolean = isWsl(facts)
const mgr: NativeFileManager | null = nativeFileManager({ platform: 'win32' })
const internals: PathOpenerInternals = { platform: 'darwin', run: openerRunner }
const canOpen: boolean = canOpenNativePath(internals)

const ac = new AbortController()
const p1: Promise<void> = openNativePath('/w/a.txt', ac.signal, internals)
const p2: Promise<void> = openNativeAssociatedPath('/w/a.html', ac.signal, internals)
const p3: Promise<void> = openNativeTextFile('/w/a.yaml', ac.signal, internals)
const p4: Promise<void> = revealNativePath('/w/a.txt', ac.signal, internals)
const p5: Promise<readonly NativeFileApplication[]> = nativeFileApplications('/w/a.txt', ac.signal, internals)
const p6: Promise<void> = openNativeFileApplication('/w/a.txt', 'app-id', ac.signal, internals)
const flds: Readonly<Record<string, string>> = desktopEntryFields('[Desktop Entry]\nName=App\n')
const dirs: readonly string[] = desktopDataDirectories('/home/u', {})
const iconP: Promise<{ readonly bytes: Buffer; readonly contentType: 'image/png' | 'image/svg+xml' } | null> =
  desktopApplicationIcon('app', dirs)

void [wslOk, mgr, canOpen, p1, p2, p3, p4, p5, p6, flds, iconP]

// @ts-expect-error NativeFileManager only accepts 'finder' | 'explorer' | 'directory'
const badMgr: NativeFileManager = 'xdg'
// @ts-expect-error isWsl expects HostEnvironmentFacts, not a number
const badFacts: boolean = isWsl(42)

void [badMgr, badFacts]
