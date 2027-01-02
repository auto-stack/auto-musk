import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { Context } from '@deepseek-ai/cordis'
import { createLaunchEnvironmentSnapshot, DSH_LAUNCH_ENVIRONMENT_KEY } from '@deepseek-ai/dsh-launch-environment'
import { apply, Config, inject, name } from './rc/packages/host/open-in-app/src/index.ts'
import { OPEN_IN_APP_CATALOG } from './rc/packages/host/open-in-app/src/catalog.ts'
import { extractAppIcon } from './rc/packages/host/open-in-app/src/icons.ts'
import { internals } from './rc/packages/host/open-in-app/src/internals.ts'
import {
  execCommand,
  expandCandidate,
  launchResolved,
  parseDesktopEntry,
  parseRegistryDump,
  resolveInternals,
  resolveOpenInAppApps,
  specFor,
} from './rc/packages/host/open-in-app/src/resolver.ts'
import {
  OPEN_IN_APP_APPS_PATH,
  OPEN_IN_APP_ICON_PREFIX_PATH,
  OPEN_IN_APP_OPEN_PATH,
} from './rc/packages/host/open-in-app/src/shared.ts'

function emit(obj: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify(obj)}`)
}

function makeRes() {
  const headers: Record<string, string> = {}
  let body = ''
  const res: any = {
    statusCode: 200,
    headers,
    setHeader(k: string, v: string) {
      headers[k.toLowerCase()] = String(v)
    },
    end(chunk?: unknown) {
      if (typeof chunk === 'string') body = chunk
      else if (Buffer.isBuffer(chunk)) body = chunk.toString('utf8')
    },
    get body() {
      return body
    },
  }
  return res
}

async function callHandler(handler: any, method: string, url: string, contentType: string, body: string) {
  const hdrs: Record<string, string> = {}
  if (contentType !== '') hdrs['content-type'] = contentType
  const req: any = Object.assign(Readable.from(body === '' ? [] : [Buffer.from(body, 'utf8')]), {
    method,
    url,
    headers: hdrs,
  })
  const res = makeRes()
  await handler(req, res)
  return res
}

async function main() {
  // case 1: catalog, parsers, expandCandidate, specFor, resolveInternals loud fail
  {
    const dump = 'ignored preamble\nHKLM\\SOFTWARE\\Test\\Code.exe\n    (默认)    REG_EXPAND_SZ    %LOCALAPPDATA%\\Code.exe\n    DisplayName    REG_SZ    VS Code\n'
    const parsedReg = parseRegistryDump(dump)
    const regSub = parsedReg.get('HKLM\\SOFTWARE\\Test\\Code.exe')!
    const desktopTxt = '# comment\n[Desktop Entry]\nExec="/opt/My App/bin" %U\nTryExec=/usr/bin/my-app\nIcon=my-app\n[Desktop Action new]\nExec=other\n'
    const parsedDe = parseDesktopEntry(desktopTxt)
    const ri = resolveInternals({
      home: '/home/u',
      env: { BINROOT: '/opt/tools' },
      resolveExecutable: async () => null,
    })
    let loudErr = ''
    try {
      resolveInternals({})
    } catch (e: any) {
      loudErr = String(e?.message ?? e)
    }
    const cursorApp = OPEN_IN_APP_CATALOG[3]!
    emit({
      case: 'case_1_catalog_and_parsers',
      step: 1,
      op: 'catalog_and_parsers',
      pluginName: name,
      catalogCount: OPEN_IN_APP_CATALOG.length,
      firstId: OPEN_IN_APP_CATALOG[0]!.id,
      lastId: OPEN_IN_APP_CATALOG[OPEN_IN_APP_CATALOG.length - 1]!.id,
      appsPath: OPEN_IN_APP_APPS_PATH,
      iconPrefixPath: OPEN_IN_APP_ICON_PREFIX_PATH,
      openPath: OPEN_IN_APP_OPEN_PATH,
      regDefault: regSub.get('(Default)'),
      regName: regSub.get('DisplayName'),
      deExec: parsedDe.exec,
      deTryExec: parsedDe.tryExec,
      deIcon: parsedDe.icon,
      execQuoted: execCommand('"/opt/My App/bin" %U'),
      execBare: execCommand('code --reuse'),
      execBlankIsNull: execCommand('') === null,
      expVar: expandCandidate('${BINROOT}/sub', ri),
      expMissingIsNull: expandCandidate('${NOPE}/sub', ri) === null,
      expHome: expandCandidate('~/scripts', ri)?.replaceAll('\\', '/'),
      hasDarwinSpec: specFor(cursorApp, 'darwin') !== undefined,
      hasFreebsdSpec: specFor(cursorApp, 'freebsd' as any) !== undefined,
      loudErrContainsRequired: loudErr.includes('resolveExecutable is required'),
    })
    console.log('CASE_PASS|case_1_catalog_and_parsers')
  }

  // case 2: resolution (SSH empty, darwin menu order, win32 single-pass + version scan + github-desktop), icons, launch
  const tmp = await mkdtemp(join(tmpdir(), 'dsh-oia-probe-'))
  try {
    let sshResolveCalls = 0
    let sshRunCalls = 0
    const sshMap = await resolveOpenInAppApps(5000, {
      platform: 'darwin',
      ssh: true,
      resolveExecutable: async () => { sshResolveCalls += 1; return null },
      run: async () => { sshRunCalls += 1; return { stdout: '', stderr: '' } },
    })

    // darwin
    const dAppsRoot = join(tmp, 'darwin-apps')
    await mkdir(join(dAppsRoot, 'Cursor.app', 'Contents', 'Resources'), { recursive: true })
    await writeFile(join(dAppsRoot, 'Cursor.app', 'Contents', 'Resources', 'AppIcon.icns'), 'icns')
    const dIn = {
      platform: 'darwin' as const,
      applicationRoots: [dAppsRoot],
      env: {},
      resolveExecutable: async () => null,
      run: async (cmd: string, args: readonly string[]) => {
        if (cmd === 'plutil') return { stdout: JSON.stringify({ CFBundleIconFile: 'AppIcon' }), stderr: '' }
        if (cmd === 'sips') {
          await writeFile(args[args.length - 1]!, 'png-bytes')
          return { stdout: '', stderr: '' }
        }
        return { stdout: '', stderr: '' }
      },
    }
    const dMap = await resolveOpenInAppApps(5000, dIn)
    const cursorApp = OPEN_IN_APP_CATALOG[3]!
    const iconOk = await extractAppIcon(cursorApp, dMap.get('cursor')!, 5000, dIn)
    const iconNone = await extractAppIcon(cursorApp, { launch: { kind: 'shell-open' } }, 5000, dIn)

    // win32 registry single-pass + version scan + github-desktop
    const wRoot = join(tmp, 'win')
    const wPf = join(wRoot, 'Program Files')
    const wLocal = join(wRoot, 'Local')
    const wApps = join(wRoot, 'Apps')
    await mkdir(join(wApps, 'VSCode'), { recursive: true })
    await writeFile(join(wApps, 'VSCode', 'Code.exe'), 'mz')
    await mkdir(join(wPf, 'JetBrains', 'IntelliJ IDEA 2024.1.9', 'bin'), { recursive: true })
    await writeFile(join(wPf, 'JetBrains', 'IntelliJ IDEA 2024.1.9', 'bin', 'idea64.exe'), 'mz')
    await mkdir(join(wPf, 'JetBrains', 'IntelliJ IDEA 2024.1.10', 'bin'), { recursive: true })
    await writeFile(join(wPf, 'JetBrains', 'IntelliJ IDEA 2024.1.10', 'bin', 'idea64.exe'), 'mz')
    await mkdir(join(wLocal, 'GitHubDesktop', 'app-3.10.0', 'resources', 'app'), { recursive: true })
    await writeFile(join(wLocal, 'GitHubDesktop', 'app-3.10.0', 'GitHubDesktop.exe'), 'mz')
    await writeFile(join(wLocal, 'GitHubDesktop', 'app-3.10.0', 'resources', 'app', 'cli.js'), 'js')
    await mkdir(join(wLocal, 'GitHubDesktop', 'app-3.11.0'), { recursive: true })
    await writeFile(join(wLocal, 'GitHubDesktop', 'app-3.11.0', 'GitHubDesktop.exe'), 'mz')
    let regCalls = 0
    const codeExe = join(wApps, 'VSCode', 'Code.exe')
    const wMap = await resolveOpenInAppApps(5000, {
      platform: 'win32',
      env: { SystemRoot: join(wRoot, 'Windows'), ProgramFiles: wPf, LOCALAPPDATA: wLocal },
      resolveExecutable: async () => null,
      run: async (cmd, args) => {
        regCalls += 1
        if (cmd === 'reg.exe' && args[1] === 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths') {
          return { stdout: `HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\Code.exe\n    (Default)    REG_SZ    "${codeExe}"\n`, stderr: '' }
        }
        return { stdout: '', stderr: '' }
      },
    })
    const ijLaunch = wMap.get('intellij')!.launch
    const ghLaunch = wMap.get('github')!.launch

    // launchResolved
    let lCalls = 0
    let lMode: 'ok' | 'fail_first' | 'enoent' = 'ok'
    let lastCmd = ''
    let lastArgs: readonly string[] = []
    const lIn = {
      resolveExecutable: async () => null,
      launch: async (cmd: string, args: readonly string[]) => {
        const idx = lCalls++
        if (lMode === 'enoent') {
          const err: any = new Error('gone')
          err.code = 'ENOENT'
          throw err
        }
        if (lMode === 'fail_first' && idx === 0) throw new Error('boom')
        lastCmd = cmd
        lastArgs = args
      },
    }
    const tokRes = { launch: { kind: 'argv' as const, command: 'git-bash', args: ['--cd={path}'] } }
    const tokOutcome = await launchResolved(tokRes, '/ws', 100, lIn)
    const tokFinalArg = lastArgs[0]
    lCalls = 0
    lMode = 'fail_first'
    const fbRes = {
      launch: { kind: 'argv' as const, command: 'xed', args: [] },
      fallbackLaunch: { kind: 'argv' as const, command: 'open', args: ['-a', 'Xcode.app'] },
    }
    const fbOutcome = await launchResolved(fbRes, '/ws', 100, lIn)
    const fbUsedCmd = lastCmd
    const fbUsedArgs = [...lastArgs]
    lCalls = 0
    lMode = 'enoent'
    const missOutcome = await launchResolved(tokRes, '/ws', 100, lIn)

    emit({
      case: 'case_2_resolution_icons_and_launch',
      step: 1,
      op: 'resolution_icons_launch',
      sshCount: sshMap.size,
      sshRunCalls,
      sshResolveCalls,
      darwinApps: [...dMap.keys()],
      iconContentType: iconOk!.contentType,
      iconNoneIsNull: iconNone === null,
      winApps: [...wMap.keys()],
      winRegCalls: regCalls,
      intellijHas2024110: ijLaunch.kind === 'argv' && ijLaunch.command.includes('2024.1.10'),
      githubHas310: ghLaunch.kind === 'argv' && ghLaunch.command.includes('app-3.10.0'),
      tokOutcome,
      tokFinalArg,
      fbOutcome,
      fbUsedCmd,
      fbUsedArgs,
      missOutcome,
    })
    console.log('CASE_PASS|case_2_resolution_icons_and_launch')

    // case 3: apply route handlers, trust fence, caching, wire validation, ENOENT refresh
    const c3Apps = join(tmp, 'c3-apps')
    const c3Ws = join(tmp, 'c3-ws')
    await mkdir(join(c3Apps, 'Cursor.app', 'Contents', 'Resources'), { recursive: true })
    await writeFile(join(c3Apps, 'Cursor.app', 'Contents', 'Resources', 'AppIcon.icns'), 'icns')
    await mkdir(c3Ws, { recursive: true })
    let sipsCalls = 0
    let c3Mode: 'ok' | 'enoent' = 'ok'
    internals.catalog = {
      platform: 'darwin',
      applicationRoots: [c3Apps],
      env: {},
      run: async (cmd, args) => {
        if (cmd === 'plutil') return { stdout: JSON.stringify({ CFBundleIconFile: 'AppIcon' }), stderr: '' }
        if (cmd === 'sips') {
          sipsCalls += 1
          await writeFile(args[args.length - 1]!, 'png-bytes')
          return { stdout: '', stderr: '' }
        }
        return { stdout: '', stderr: '' }
      },
      launch: async () => {
        if (c3Mode === 'enoent') {
          const err: any = new Error('gone')
          err.code = 'ENOENT'
          throw err
        }
      },
    }
    let rejection: 401 | 403 | undefined = 403
    const routes = new Map<string, any>()
    const ctx = new Context()
    ctx.provide(DSH_LAUNCH_ENVIRONMENT_KEY, createLaunchEnvironmentSnapshot([]))
    ctx.provide('connection', { requestRejection: () => rejection } as never)
    ctx.provide('subprocess', { resolveExecutable: async () => null } as never)
    ctx.provide('webServer', {
      register: (route: any) => {
        routes.set(route.path, route.handler)
        return () => {}
      },
    } as never)
    apply(ctx, Config({ probeTimeoutMs: 5000, iconTimeoutMs: 5000, launchWatchMs: 1000 }))
    const hApps = routes.get(OPEN_IN_APP_APPS_PATH)
    const hIcon = routes.get(OPEN_IN_APP_ICON_PREFIX_PATH)
    const hOpen = routes.get(OPEN_IN_APP_OPEN_PATH)

    const r403 = await callHandler(hApps, 'GET', OPEN_IN_APP_APPS_PATH, '', '')
    rejection = undefined
    const r405Apps = await callHandler(hApps, 'POST', OPEN_IN_APP_APPS_PATH, '', '')
    const r405Open = await callHandler(hOpen, 'GET', OPEN_IN_APP_OPEN_PATH, '', '')
    const rApps = await callHandler(hApps, 'GET', OPEN_IN_APP_APPS_PATH, '', '')
    const rIcon1 = await callHandler(hIcon, 'GET', '/open-in-app/icon/cursor', '', '')
    const rIcon2 = await callHandler(hIcon, 'GET', '/open-in-app/icon/cursor', '', '')
    const rIcon404 = await callHandler(hIcon, 'GET', '/open-in-app/icon/nonesuch', '', '')
    const r415 = await callHandler(hOpen, 'POST', OPEN_IN_APP_OPEN_PATH, 'text/plain', '{}')
    const r413 = await callHandler(hOpen, 'POST', OPEN_IN_APP_OPEN_PATH, 'application/json', 'x'.repeat(66000))
    const r400Bad = await callHandler(hOpen, 'POST', OPEN_IN_APP_OPEN_PATH, 'application/json', 'not-json')
    const r400App = await callHandler(hOpen, 'POST', OPEN_IN_APP_OPEN_PATH, 'application/json', JSON.stringify({ app: 'nonesuch', path: c3Ws }))
    const r400Rel = await callHandler(hOpen, 'POST', OPEN_IN_APP_OPEN_PATH, 'application/json', JSON.stringify({ app: 'cursor', path: 'rel/dir' }))
    const r404Dir = await callHandler(hOpen, 'POST', OPEN_IN_APP_OPEN_PATH, 'application/json', JSON.stringify({ app: 'cursor', path: join(tmp, 'missing-dir') }))
    const r200Open = await callHandler(hOpen, 'POST', OPEN_IN_APP_OPEN_PATH, 'application/json; charset=utf-8', JSON.stringify({ app: 'cursor', path: c3Ws }))

    c3Mode = 'enoent'
    await rm(join(c3Apps, 'Cursor.app'), { recursive: true, force: true })
    const r502Stale = await callHandler(hOpen, 'POST', OPEN_IN_APP_OPEN_PATH, 'application/json', JSON.stringify({ app: 'cursor', path: c3Ws }))
    const rAppsAfter = await callHandler(hApps, 'GET', OPEN_IN_APP_APPS_PATH, '', '')
    internals.catalog = {}

    emit({
      case: 'case_3_routes_and_trust_fence',
      step: 1,
      op: 'routes_and_trust_fence',
      inject: [...inject],
      s403: r403.statusCode,
      s405Apps: r405Apps.statusCode,
      allowApps: r405Apps.headers.allow,
      s405Open: r405Open.statusCode,
      allowOpen: r405Open.headers.allow,
      appsStatus: rApps.statusCode,
      appsBody: JSON.parse(rApps.body),
      icon1Status: rIcon1.statusCode,
      icon1Type: rIcon1.headers['content-type'],
      icon2Status: rIcon2.statusCode,
      sipsCallsAfter2: sipsCalls,
      icon404Status: rIcon404.statusCode,
      s415: r415.statusCode,
      s413: r413.statusCode,
      s400Bad: r400Bad.statusCode,
      s400App: r400App.statusCode,
      s400Rel: r400Rel.statusCode,
      s404Dir: r404Dir.statusCode,
      s200Open: r200Open.statusCode,
      s200Body: JSON.parse(r200Open.body),
      s502Stale: r502Stale.statusCode,
      appsAfterBody: JSON.parse(rAppsAfter.body),
    })
    console.log('CASE_PASS|case_3_routes_and_trust_fence')
  } finally {
    internals.catalog = {}
    await rm(tmp, { recursive: true, force: true })
  }
  console.log('ALL_SPEC_PASS|3')
}

main()
