import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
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
  type NativeCommandRunner,
} from '@deepseek-ai/dsh-native-command'

const rawStdoutLog = console.log.bind(console)

function trace(c: string, step: number, op: string, payload: Record<string, unknown>): void {
  rawStdoutLog(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string): void {
  rawStdoutLog(`CASE_PASS|${c}`)
}

async function runCase1(): Promise<void> {
  const c = 'case_1_v01_host_env_and_path_opener_intents'

  const wslResults = [
    isWsl({ platform: 'darwin', env: { WSL_DISTRO_NAME: 'Ubuntu' }, osRelease: 'microsoft' }),
    isWsl({ platform: 'linux', env: { WSL_DISTRO_NAME: 'Ubuntu' }, osRelease: '6.8' }),
    isWsl({ platform: 'linux', env: { WSL_INTEROP: '/run/WSL/1' }, osRelease: '6.8' }),
    isWsl({ platform: 'linux', env: {}, osRelease: '5.15.1-Microsoft-Standard' }),
    isWsl({ platform: 'linux', env: {}, osRelease: '6.8.0-generic' }),
  ]

  const canOpenResults = [
    canOpenNativePath({ platform: 'darwin' }),
    canOpenNativePath({ platform: 'win32' }),
    canOpenNativePath({ platform: 'linux', env: {}, osRelease: '6.8' }),
    canOpenNativePath({ platform: 'linux', env: { DISPLAY: ':0' }, osRelease: '6.8' }),
    canOpenNativePath({ platform: 'linux', env: { WAYLAND_DISPLAY: 'wayland-0' }, osRelease: '6.8' }),
    canOpenNativePath({ platform: 'freebsd' as NodeJS.Platform }),
  ]

  const managers = [
    nativeFileManager({ platform: 'darwin' }),
    nativeFileManager({ platform: 'win32' }),
    nativeFileManager({ platform: 'linux', env: {}, osRelease: '6.8' }),
    nativeFileManager({ platform: 'linux', env: { WSL_DISTRO_NAME: 'Ubuntu' }, osRelease: '6.8' }),
    nativeFileManager({ platform: 'freebsd' as NodeJS.Platform }),
  ]

  trace(c, 1, 'wsl_desktop_capability_and_file_manager', {
    wsl: wslResults,
    can_open: canOpenResults,
    managers,
  })

  const ac = new AbortController()
  const plist = `
    {
      LSHandlerPreferredVersions = {
        LSHandlerRoleAll = "com.ignored.old";
      };
      LSHandlerURLScheme = https;
      LSHandlerRoleAll = "com.apple.Safari";
    }
  `
  const darwinCalls: Array<[string, readonly string[]]> = []
  const darwinRun: NativeCommandRunner = async (cmd, args) => {
    darwinCalls.push([cmd, args])
    if (cmd === 'defaults') return { stdout: plist, stderr: '' }
    return { stdout: '', stderr: '' }
  }
  await openNativePath('/w/index.html', ac.signal, { platform: 'darwin', run: darwinRun })
  await openNativeAssociatedPath('/w/index.html', ac.signal, { platform: 'darwin', run: darwinRun })
  await openNativeTextFile('/w/cfg.yaml', ac.signal, { platform: 'darwin', run: darwinRun })

  const linuxCalls: Array<[string, readonly string[]]> = []
  const linuxRun: NativeCommandRunner = async (cmd, args) => {
    linuxCalls.push([cmd, args])
    return { stdout: '', stderr: '' }
  }
  await openNativePath('/w/pic.svg', ac.signal, { platform: 'linux', osRelease: '6.8', env: { BROWSER: 'firefox' }, run: linuxRun })
  await openNativeAssociatedPath('/w/pic.svg', ac.signal, { platform: 'linux', osRelease: '6.8', env: { BROWSER: 'firefox' }, run: linuxRun })
  await openNativePath('/w/pic.svg', ac.signal, { platform: 'linux', osRelease: '6.8', env: {}, run: linuxRun })

  let unsupMsg = ''
  try {
    await openNativePath('/w/a.txt', ac.signal, { platform: 'sunos' as NodeJS.Platform, run: linuxRun })
  } catch (e) {
    unsupMsg = (e as Error).message
  }

  trace(c, 2, 'open_intents_browser_precedence_and_errors', {
    darwin_calls: darwinCalls,
    linux_calls: linuxCalls,
    unsupported_msg: unsupMsg,
  })

  casePass(c)
}

async function runCase2(): Promise<void> {
  const c = 'case_2_v02_explorer_encoding_reveal_and_abort'

  const ac = new AbortController()
  const encoded: string[] = []
  const winRun: NativeCommandRunner = async (_cmd, args) => {
    encoded.push(args[0] ?? '')
    return { stdout: '', stderr: '' }
  }

  const winPaths = [
    "C:\\work\\o'reilly, & 100%.txt",
    'C:\\work\\plain.txt',
    'C:\\work\\key=value.txt',
    'C:\\my files\\报告,#%.txt',
    'C:\\目录\\a,b=c.txt',
    '\\\\?\\C:\\work\\a,b.txt',
    '\\\\wsl.localhost\\Ubuntu\\home\\test user\\settings.yaml',
    'C:\\work\\dir,comma',
  ]
  for (const p of winPaths) {
    await openNativePath(p, ac.signal, { platform: 'win32', run: winRun })
  }

  trace(c, 1, 'explorer_uri_encoding_and_unc_normalization', {
    targets: encoded,
  })

  const revealCalls: Array<[string, readonly string[]]> = []
  const revRun: NativeCommandRunner = async (cmd, args) => {
    revealCalls.push([cmd, args])
    if (cmd === 'wslpath') return { stdout: 'C:\\work\\报告.txt\n', stderr: '' }
    return { stdout: '', stderr: '' }
  }
  await revealNativePath('/Users/a/file.txt', ac.signal, { platform: 'darwin', run: revRun })
  await revealNativePath('C:\\work\\my report.txt', ac.signal, { platform: 'win32', run: revRun })
  await revealNativePath('/mnt/c/work/报告.txt', ac.signal, { platform: 'linux', env: { WSL_DISTRO_NAME: 'Ubuntu' }, run: revRun })
  await revealNativePath('/home/u/docs/a.txt', ac.signal, { platform: 'linux', osRelease: '6.8', env: {}, run: revRun })

  // Explorer exit 1 delegate succeeds
  const exit1Run: NativeCommandRunner = async () => {
    throw Object.assign(new Error('exit 1'), { code: 1 })
  }
  let exit1Ok = true
  try {
    await openNativePath('C:\\work\\ok.txt', ac.signal, { platform: 'win32', run: exit1Run })
  } catch {
    exit1Ok = false
  }

  // Explorer exit 2 rejects
  const exit2Run: NativeCommandRunner = async () => {
    throw Object.assign(new Error('exit 2'), { code: 2 })
  }
  let exit2Rejected = false
  try {
    await openNativePath('C:\\work\\bad.txt', ac.signal, { platform: 'win32', run: exit2Run })
  } catch {
    exit2Rejected = true
  }

  // Cancellation wins over Explorer exit 1
  const abortAc = new AbortController()
  const abortExit1Run: NativeCommandRunner = async () => {
    abortAc.abort()
    throw Object.assign(new Error('exit 1'), { code: 1 })
  }
  let abortWon = false
  try {
    await openNativePath('C:\\work\\ab.txt', abortAc.signal, { platform: 'win32', run: abortExit1Run })
  } catch {
    abortWon = true
  }

  // Empty wslpath rejects
  let emptyWslErr = ''
  try {
    await openNativePath('/mnt/c/x.txt', ac.signal, {
      platform: 'linux',
      env: { WSL_DISTRO_NAME: 'Ubuntu' },
      run: async () => ({ stdout: '\n', stderr: '' }),
    })
  } catch (e) {
    emptyWslErr = (e as Error).message
  }

  trace(c, 2, 'reveal_actions_explorer_delegate_and_wsl_errors', {
    reveal_calls: revealCalls,
    exit1_ok: exit1Ok,
    exit2_rejected: exit2Rejected,
    abort_won: abortWon,
    empty_wsl_err: emptyWslErr,
  })

  casePass(c)
}

async function runCase3(): Promise<void> {
  const c = 'case_3_v03_desktop_entry_linux_and_types_validation'

  const fields = desktopEntryFields(
    '# Comment\n[Desktop Action Open]\nName=Wrong\n[Desktop Entry]\nName = Custom Editor\nName[zh] = 编辑器\nIcon = app-icon\nHidden = false\n',
  )
  const dataDirs = desktopDataDirectories('/home/tester', {
    XDG_DATA_HOME: '/custom/home',
    XDG_DATA_DIRS: '/opt/share:/usr/share',
  })

  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-nc-probe3-'))
  try {
    const shareA = path.join(rootDir, 'shareA')
    const shareB = path.join(rootDir, 'shareB')
    fs.mkdirSync(path.join(shareA, 'applications', 'vendor'), { recursive: true })
    fs.mkdirSync(path.join(shareA, 'icons', 'hicolor', '48x48', 'apps'), { recursive: true })
    fs.mkdirSync(path.join(shareB, 'pixmaps'), { recursive: true })

    fs.writeFileSync(
      path.join(shareA, 'applications', 'vendor', 'ed.desktop'),
      '[Desktop Entry]\nName=DefaultEd\nName[zh]=中文编辑器\nName[zh_CN]=简体编辑器\nIcon=my-ed\n',
    )
    fs.writeFileSync(
      path.join(shareA, 'applications', 'hidden.desktop'),
      '[Desktop Entry]\nName=HiddenApp\nHidden=true\n',
    )
    const pngBytes = Buffer.from([137, 80, 78, 71])
    fs.writeFileSync(path.join(shareA, 'icons', 'hicolor', '48x48', 'apps', 'my-ed.png'), pngBytes)
    fs.writeFileSync(path.join(shareB, 'pixmaps', 'fallback.svg'), '<svg/>')

    const foundIcon = await desktopApplicationIcon('my-ed', [shareA, shareB])
    const pixIcon = await desktopApplicationIcon('fallback', [shareA, shareB])
    const missingIcon = await desktopApplicationIcon('missing', [shareA, shareB])

    trace(c, 1, 'desktop_entry_fields_dirs_and_icon_lookup', {
      fields,
      data_dirs_count: dataDirs.length,
      data_dir_0: dataDirs[0] ?? '',
      found_icon_ct: foundIcon?.contentType ?? null,
      pix_icon_ct: pixIcon?.contentType ?? null,
      missing_icon_null: missingIcon === null,
    })

    const ac = new AbortController()
    const linuxApps = await nativeFileApplications('/tmp/readme.md', ac.signal, {
      platform: 'linux',
      osRelease: '6.8.0-generic',
      env: { XDG_DATA_HOME: shareA, XDG_DATA_DIRS: shareB, LC_ALL: 'zh_CN.UTF-8' },
      run: async (cmd, args) => {
        if (cmd === 'gio' && args[0] === 'info') {
          return { stdout: 'attributes:\n  standard::content-type: text/markdown\n', stderr: '' }
        }
        return {
          stdout: 'Default application for «text/markdown»: vendor-ed.desktop\nRegistered applications:\n\tvendor-ed.desktop\n\thidden.desktop\n',
          stderr: '',
        }
      },
    })

    // Exercise parseNativeFileApplications validation via win32 JSON parser
    const validPngJson = JSON.stringify([
      { id: 'app1', name: 'App 1', default: true, icon: 'data:image/png;base64,iVBORw==' },
      { id: 'app2', name: 'App 2', default: false, icon: null },
    ])
    const winParsed = await nativeFileApplications('C:\\a.txt', ac.signal, {
      platform: 'win32',
      run: async () => ({ stdout: validPngJson, stderr: '' }),
    })

    const badPayloads = [
      '{}',
      '[null]',
      '[{"id":"","name":"A","default":false,"icon":null}]',
      '[{"id":"a","name":"A","default":false,"icon":"javascript:alert(1)"}]',
    ]
    const badRejected: boolean[] = []
    for (const bp of badPayloads) {
      let rejected = false
      try {
        await nativeFileApplications('C:\\a.txt', ac.signal, {
          platform: 'win32',
          run: async () => ({ stdout: bp, stderr: '' }),
        })
      } catch {
        rejected = true
      }
      badRejected.push(rejected)
    }

    trace(c, 2, 'linux_gio_applications_and_payload_validation', {
      linux_apps: linuxApps.map(a => ({
        rel_desktop: a.id.endsWith('applications/vendor/ed.desktop') || a.id.endsWith('applications\\vendor\\ed.desktop'),
        name: a.name,
        default: a.default,
        icon: a.icon,
      })),
      win_parsed: winParsed,
      bad_rejected: badRejected,
    })
  } finally {
    fs.rmSync(rootDir, { recursive: true, force: true })
  }

  casePass(c)
}

async function runCase4(): Promise<void> {
  const c = 'case_4_v04_file_applications_mac_dedupe_windows_and_open'
  const ac = new AbortController()

  const macPayload = JSON.stringify([
    { id: '/a/DupV1.app', name: 'Editor', default: false, icon: null, bundle: 'com.ed', version: '1.2' },
    { id: '/a/DupV2.app', name: 'Editor', default: false, icon: null, bundle: 'com.ed', version: '1.10' },
    { id: '/a/DefCopy.app', name: 'Note', default: false, icon: null, bundle: 'com.note', version: '2.0' },
    { id: '/b/DefCopy.app', name: 'Note', default: true, icon: null, bundle: 'com.note', version: '1.0' },
    { id: '/c/DefCopy.app', name: 'Note', default: false, icon: null, bundle: 'com.note', version: '3.0' },
    { id: '/a/NoBundle.app', name: 'Plain', default: false, icon: null, bundle: null, version: null },
  ])
  const macQueryModes: string[] = []
  const macRun: NativeCommandRunner = async (_cmd, args) => {
    macQueryModes.push(args[5] ?? '')
    return { stdout: macPayload, stderr: '' }
  }
  const shown = await nativeFileApplications('/w/doc.md', ac.signal, { platform: 'darwin', run: macRun })

  // Launch a copy collapsed out by dedupe: succeeds because validation runs with display=false
  const launchCalls: Array<[string, readonly string[]]> = []
  const openRun: NativeCommandRunner = async (cmd, args) => {
    launchCalls.push([cmd, args])
    if (cmd === 'osascript') return { stdout: macPayload, stderr: '' }
    return { stdout: '', stderr: '' }
  }
  await openNativeFileApplication('/w/doc.md', '/a/DupV1.app', ac.signal, { platform: 'darwin', run: openRun })

  let unregMsg = ''
  try {
    await openNativeFileApplication('/w/doc.md', '/a/Unregistered.app', ac.signal, { platform: 'darwin', run: openRun })
  } catch (e) {
    unregMsg = (e as Error).message
  }

  trace(c, 1, 'macos_dedupe_and_registered_launch_validation', {
    mac_modes: macQueryModes,
    shown_ids: shown.map(a => a.id),
    launch_last_args: launchCalls[1]?.[1] ?? [],
    unreg_msg: unregMsg,
  })

  // Windows PowerShell script inspection + Base64 + temp cleanup
  let psHasBom = false
  let psHasBase64Path = false
  let psHasBase64App = false
  let psModeOpen = false
  let psScriptPath = ''
  let psArgPrefix: readonly string[] = []
  const winPsRun: NativeCommandRunner = async (_cmd, args) => {
    psArgPrefix = args.slice(0, 6)
    psScriptPath = args[6] ?? ''
    const content = fs.readFileSync(psScriptPath, 'utf8')
    psHasBom = content.startsWith('\uFEFF')
    psHasBase64Path = content.includes(Buffer.from('C:\\音频.mp3', 'utf8').toString('base64'))
    psHasBase64App = content.includes(Buffer.from('App.Player', 'utf8').toString('base64'))
    psModeOpen = content.includes('[DshFileAssociations]::Open($path, $application)')
    return { stdout: '', stderr: '' }
  }
  await openNativeFileApplication('/mnt/c/音频.mp3', 'App.Player', ac.signal, {
    platform: 'linux',
    env: { WSL_DISTRO_NAME: 'Ubuntu' },
    run: async (cmd, args, sig, win) => {
      if (cmd === 'wslpath') return { stdout: 'C:\\音频.mp3\n', stderr: '' }
      return winPsRun(cmd, args, sig, win)
    },
  })
  const psCleanedUp = psScriptPath !== '' && !fs.existsSync(psScriptPath)
  const unsupportedApps = await nativeFileApplications('/f.mp3', ac.signal, { platform: 'freebsd' as NodeJS.Platform })

  trace(c, 2, 'windows_powershell_bom_base64_and_cleanup', {
    ps_arg_prefix: psArgPrefix,
    ps_ends_associations: psScriptPath.endsWith('associations.ps1'),
    ps_flags: [psHasBom, psHasBase64Path, psHasBase64App, psModeOpen, psCleanedUp],
    unsupported_len: unsupportedApps.length,
  })

  casePass(c)
}

async function main(): Promise<void> {
  await runCase1()
  await runCase2()
  await runCase3()
  await runCase4()
  rawStdoutLog('ALL_SPEC_PASS|4')
}

await main()
