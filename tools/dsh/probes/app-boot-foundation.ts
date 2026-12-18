import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import { assertBundlePlatform } from './rc/packages/boot/app-boot/src/bundle-platform.ts'
import {
  evaluatePluginCompatibility,
  getDshRuntimeVersion,
  pluginCompatibilityWarning,
} from './rc/packages/boot/app-boot/src/plugin-compatibility.ts'
import {
  isExactPluginVersion,
  PROFILE_COMPATIBILITY_FILENAME,
  readProfileCompatibility,
  readProfileVersionExemptions,
  setProfileVersionExemption,
  validatePluginVersionExemption,
} from './rc/packages/boot/app-boot/src/profile-compatibility.ts'
import { captureStartupComposition } from './rc/packages/boot/app-boot/src/startup-diagnostics.ts'

const rawStdoutLog = console.log.bind(console)

function trace(c: string, step: number, op: string, payload: Record<string, unknown>): void {
  rawStdoutLog(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string): void {
  rawStdoutLog(`CASE_PASS|${c}`)
}

async function runCase1(): Promise<void> {
  const c = 'case_1_v01_bundle_platform_and_wsl_admission'
  const wsl = { env: {}, osRelease: '6.6.87.2-microsoft-standard-WSL2' }
  const linux = { env: {}, osRelease: '6.8.0-generic' }

  const checks: Array<{ label: string; ok: boolean; err_name: string; msg: string }> = []
  const runAdm = (label: string, platforms: unknown, platform: string, facts?: { env?: Record<string, string | undefined>; osRelease?: string }): void => {
    try {
      assertBundlePlatform(platforms, platform, facts)
      checks.push({ label, ok: true, err_name: '', msg: '' })
    } catch (e) {
      const err = e as Error
      checks.push({
        label,
        ok: false,
        err_name: err.name,
        msg: err.message,
      })
    }
  }

  runAdm('undef_linux', undefined, 'linux')
  runAdm('explicit_darwin', ['darwin', 'win32', 'linux'], 'darwin')
  runAdm('wsl_on_wsl2', ['win32', 'wsl'], 'linux', wsl)
  runAdm('wsl_on_plain_linux', ['win32', 'wsl'], 'linux', linux)
  runAdm('wsl_on_win32', ['wsl'], 'win32', wsl)
  runAdm('win32_on_wsl', ['win32'], 'linux', wsl)
  runAdm('darwin_on_linux', ['darwin'], 'linux')

  trace(c, 1, 'wsl_and_host_admission', { checks })

  const badInputs: Array<[string, unknown]> = [
    ['null', null],
    ['bool', true],
    ['str', 'darwin'],
    ['empty', []],
    ['num_el', [1]],
    ['empty_el', ['']],
    ['upper', ['Darwin']],
    ['space', [' darwin']],
    ['macos', ['macos']],
    ['typo', ['darwin', 'linxu']],
    ['mixed_bool', ['darwin', false]],
  ]
  const badResults: Array<{ label: string; threw: boolean; msg: string }> = []
  for (const [label, val] of badInputs) {
    let threw = false
    let msg = ''
    try {
      assertBundlePlatform(val, 'darwin')
    } catch (e) {
      threw = true
      msg = (e as Error).message
    }
    badResults.push({ label, threw, msg })
  }

  trace(c, 2, 'malformed_platform_metadata', { bad_results: badResults })
  casePass(c)
}

async function runCase2(): Promise<void> {
  const c = 'case_2_v02_plugin_compatibility_semver_and_warning'
  const runtimeVersion = getDshRuntimeVersion()
  const runtime = '0.1.7-alpha.1'
  const identity = { name: '@example/plugin', version: '2.0.0' }
  const incompatible = { ...identity, peerDependencies: { '@deepseek-ai/dsh': '^0.2.0' } }

  const prereleaseRanges = ['*', '^0.1.0', '~0.1.0', '>=0.1.0 <0.2.0', '0.1.x', '0.1.0 - 0.1.9', '^0.2.0 || ^0.1.0', runtime]
  const prereleaseOk = prereleaseRanges.map((r) => evaluatePluginCompatibility({ ...identity, peerDependencies: { '@deepseek-ai/dsh': r, '@deepseek-ai/dsh-session': r } }, {}, runtime) === undefined)

  const workspacePeersOk = ['workspace:^', 'workspace:~', 'workspace:*'].map((r) =>
    evaluatePluginCompatibility({ ...identity, peerDependencies: { '@deepseek-ai/dsh-session': r } }, {}, runtime) === undefined,
  )
  const enginesWs = evaluatePluginCompatibility({ ...identity, engines: { dsh: 'workspace:*' }, peerDependencies: { '@deepseek-ai/dsh': '*' } }, {}, runtime)
  const enginesPassIgnoresPeers = evaluatePluginCompatibility({ ...identity, engines: { dsh: '^0.1.0' }, peerDependencies: { '@deepseek-ai/dsh': '^0.2.0' } }, {}, runtime)
  const enginesFailIgnoresPeers = evaluatePluginCompatibility({ ...identity, engines: { dsh: '^0.2.0' }, peerDependencies: { '@deepseek-ai/dsh': '*' } }, {}, runtime)

  const multiPeers = evaluatePluginCompatibility({
    ...identity,
    peerDependencies: {
      '@deepseek-ai/dsh': '^0.1.0',
      '@deepseek-ai/dsh-session': '>=0.2.0',
      '@deepseek-ai/dsh-tools': '<0.1.0',
      '@deepseek-ai/cordis': '^99.0.0',
      '@deepseek-ai/dshx': '^99',
    },
  }, {}, runtime)

  const inheritedManifest = evaluatePluginCompatibility(Object.create(incompatible) as object, {}, runtime)
  const inheritedEngines = evaluatePluginCompatibility({ ...identity, engines: Object.create({ dsh: '^0.2.0' }) as object, peerDependencies: { '@deepseek-ai/dsh': '*' } }, {}, runtime)
  const inheritedPeers = evaluatePluginCompatibility({ ...identity, peerDependencies: Object.assign(Object.create({ '@deepseek-ai/dsh': '^99' }) as object, { '@deepseek-ai/dsh-session': '*' }) }, {}, runtime)

  let nonStringCordisErr = ''
  try {
    evaluatePluginCompatibility({ ...identity, peerDependencies: { '@deepseek-ai/cordis': 1 } }, {}, runtime)
  } catch (e) {
    nonStringCordisErr = (e as Error).message
  }

  trace(c, 1, 'runtime_engines_peers_and_own_props', {
    runtime_version: runtimeVersion,
    prerelease_ok: prereleaseOk,
    workspace_peers_ok: workspacePeersOk,
    engines_ws_req: enginesWs?.requirements ?? null,
    engines_pass_undef: enginesPassIgnoresPeers === undefined,
    engines_fail_req: enginesFailIgnoresPeers?.requirements ?? null,
    multi_peers_req: multiPeers?.requirements ?? null,
    inherited_ignored: [inheritedManifest === undefined, inheritedEngines === undefined, inheritedPeers === undefined],
    non_string_cordis_err: nonStringCordisErr,
  })

  const captureErr = (fn: () => unknown): string => {
    try {
      fn()
      return ''
    } catch (e) {
      return (e as Error).message
    }
  }

  const errs = {
    bad_rv: captureErr(() => evaluatePluginCompatibility({}, {}, 'invalid')),
    arr_manifest: captureErr(() => evaluatePluginCompatibility([] as unknown as object, {}, runtime)),
    bad_engines: captureErr(() => evaluatePluginCompatibility({ ...identity, engines: [] }, {}, runtime)),
    bad_engines_dsh: captureErr(() => evaluatePluginCompatibility({ ...identity, engines: { dsh: 1 } }, {}, runtime)),
    missing_name: captureErr(() => evaluatePluginCompatibility({ version: '1.0.0', peerDependencies: incompatible.peerDependencies }, {}, runtime)),
    blank_version: captureErr(() => evaluatePluginCompatibility({ name: '@ex/p', version: '  ', peerDependencies: incompatible.peerDependencies }, {}, runtime)),
  }

  const exemptions = { '@example/plugin@2.0.0': [runtime] }
  const ownEx = Object.assign(Object.create(null) as object, exemptions) as Record<string, string[]>
  const inheritedEx = Object.create(exemptions) as Record<string, string[]>
  const exChecks = [
    evaluatePluginCompatibility(incompatible, exemptions, runtime)?.exempted ?? null,
    evaluatePluginCompatibility({ ...incompatible, version: '2.0.1' }, exemptions, runtime)?.exempted ?? null,
    evaluatePluginCompatibility(incompatible, exemptions, `${runtime}+build`)?.exempted ?? null,
    evaluatePluginCompatibility(incompatible, { '@example/plugin@2.0.0': ['^0.1.0'] }, runtime)?.exempted ?? null,
    evaluatePluginCompatibility(incompatible, inheritedEx, runtime)?.exempted ?? null,
    evaluatePluginCompatibility(incompatible, ownEx, runtime)?.exempted ?? null,
    evaluatePluginCompatibility({ ...incompatible, name: 'constructor' }, { 'constructor@2.0.0': [runtime] }, runtime)?.exempted ?? null,
  ]

  const issueBase = {
    ...identity,
    runtimeVersion: runtime,
    requirements: { '@deepseek-ai/dsh': '^0.2.0', '@deepseek-ai/dsh-session': 'broken' },
  }
  const wFalse = pluginCompatibilityWarning({ ...issueBase, exempted: false })
  const wTrue = pluginCompatibilityWarning({ ...issueBase, exempted: true })

  trace(c, 2, 'errors_exemptions_and_warnings', {
    errs,
    ex_checks: exChecks,
    warning_false: wFalse,
    warning_true: wTrue,
  })
  casePass(c)
}

async function runCase3(): Promise<void> {
  const c = 'case_3_v03_profile_compatibility_read_grant_revoke_and_repair'
  const runtime = getDshRuntimeVersion()
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-compat-probe-'))
  try {
    const normRoot = root.replaceAll('\\', '/')
    const normText = (s: string): string => s.replaceAll('\\', '/').replaceAll(normRoot, '<PROFILE>')
    const normWarnings = (ws: readonly string[]): string[] => ws.map(normText)

    const exactCases = ['1.2.3', '1.2.3-alpha.1', '1.2.3+build.7', '1.2.3-alpha+build', 'v1.2.3', '^1.2.3', ' 1.2.3', '01.2.3']
    const exactFlags = exactCases.map((v) => isExactPluginVersion(v))

    const valErr = (pv: string, rv: string): string => {
      try {
        validatePluginVersionExemption(pv, rv)
        return ''
      } catch (e) {
        return (e as Error).message
      }
    }
    const valChecks = [
      valErr('@scope/plugin@1.2.3-alpha+build', '1.2.3-alpha+build'),
      valErr('plugin', '1.2.3'),
      valErr('plugin@^1.2.3', '1.2.3'),
      valErr('../plugin@1.2.3', '1.2.3'),
      valErr('plugin@1.2.3', '*'),
    ]

    const dirEnoent = path.join(root, 'missing-dir')
    const enoentRead = readProfileCompatibility(dirEnoent)

    const dirBadJson = path.join(root, 'bad-json')
    fs.mkdirSync(dirBadJson, { recursive: true })
    fs.writeFileSync(path.join(dirBadJson, PROFILE_COMPATIBILITY_FILENAME), '{bad')
    const badJsonRead = readProfileCompatibility(dirBadJson)
    const badJsonPrefixOk = normText(badJsonRead.warnings[0] ?? '').startsWith('<PROFILE>/bad-json/compatibility.json is not valid JSON (')

    const dirArr = path.join(root, 'arr-json')
    fs.mkdirSync(dirArr, { recursive: true })
    fs.writeFileSync(path.join(dirArr, PROFILE_COMPATIBILITY_FILENAME), '[]')
    const arrRead = readProfileCompatibility(dirArr)

    const dirMixed = path.join(root, 'mixed-json')
    fs.mkdirSync(dirMixed, { recursive: true })
    fs.writeFileSync(
      path.join(dirMixed, PROFILE_COMPATIBILITY_FILENAME),
      JSON.stringify({ 'good@1.2.3': [runtime], 'bad@^1.0.0': [runtime], 'also-good@2.0.0': [], 'badval@1.0.0': 'nope' }),
    )
    const mixedRead = readProfileCompatibility(dirMixed)

    trace(c, 1, 'exact_versions_and_tolerant_read', {
      filename: PROFILE_COMPATIBILITY_FILENAME,
      exact_flags: exactFlags,
      val_checks: valChecks,
      enoent: enoentRead,
      bad_json: { rewritable: badJsonRead.rewritable, prefix_ok: badJsonPrefixOk, exemptions: badJsonRead.exemptions },
      arr_read: { rewritable: arrRead.rewritable, warnings: normWarnings(arrRead.warnings), exemptions: arrRead.exemptions },
      mixed: { rewritable: mixedRead.rewritable, warnings: normWarnings(mixedRead.warnings), exemptions: mixedRead.exemptions },
    })

    const dirGrant = path.join(root, 'nested', 'profile')
    const catchAsync = async (p: Promise<void>): Promise<string> => {
      try {
        await p
        return ''
      } catch (e) {
        return (e as Error).message
      }
    }
    const noConsentErr = await catchAsync(setProfileVersionExemption(dirGrant, 'plugin@1.0.0', runtime, true, false))
    const staleRvErr = await catchAsync(setProfileVersionExemption(dirGrant, 'plugin@1.0.0', '9.9.9', true, true))

    await setProfileVersionExemption(dirGrant, 'plugin@1.0.0', runtime, true, true)
    await setProfileVersionExemption(dirGrant, 'other@2.0.0', runtime, true, true)
    await setProfileVersionExemption(dirGrant, 'plugin@1.0.0', runtime, true, true)
    const afterGrant = readProfileVersionExemptions(dirGrant)
    const fileTextGrant = fs.readFileSync(path.join(dirGrant, PROFILE_COMPATIBILITY_FILENAME), 'utf8').replaceAll('\r\n', '\n')

    fs.writeFileSync(
      path.join(dirGrant, PROFILE_COMPATIBILITY_FILENAME),
      JSON.stringify({ 'plugin@1.0.0': [runtime, '0.0.1'], 'other@2.0.0': [runtime] }),
    )
    await setProfileVersionExemption(dirGrant, 'plugin@1.0.0', '0.0.1', false, false)
    const afterHistRevoke = readProfileVersionExemptions(dirGrant)
    await setProfileVersionExemption(dirGrant, 'plugin@1.0.0', runtime, false, false)
    const afterCurrRevoke = readProfileVersionExemptions(dirGrant)

    fs.writeFileSync(path.join(dirGrant, PROFILE_COMPATIBILITY_FILENAME), JSON.stringify({ 'plugin@*': [runtime] }))
    const refuseRepairErr = normText(await catchAsync(setProfileVersionExemption(dirGrant, 'other@1.0.0', runtime, true, true)))

    trace(c, 2, 'grant_dedupe_revoke_and_repair_guard', {
      no_consent_has_risk: noConsentErr.includes('crashes or data loss'),
      stale_rv_has_runs_dsh: staleRvErr.includes(`runs DSH ${runtime}`),
      after_grant: afterGrant,
      file_text_grant: fileTextGrant,
      after_hist_revoke: afterHistRevoke,
      after_curr_revoke: afterCurrRevoke,
      refuse_repair_err: refuseRepairErr,
    })
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
  casePass(c)
}

async function runCase4(): Promise<void> {
  const c = 'case_4_v04_startup_diagnostics_scopes_caps_and_order'

  const ctx = new Context()
  await ctx.plugin(Loader, { baseUrl: 'file:///app/cordis.yml' })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ldrAny = ctx.loader as any
  const ldr = ctx.loader
  ldrAny.builtins['ok-act'] = {
    name: 'ok-act',
    apply(child: Context) {
      child.provide('alpha', {})
      child.provide('beta', undefined)
    },
  }
  ldrAny.builtins['iso-prov'] = {
    name: 'iso-prov',
    apply(child: Context) {
      child.isolate('beta').plugin({
        name: 'nested-iso',
        apply(grand: Context) {
          grand.provide('beta', undefined)
        },
      })
    },
  }
  ldrAny.builtins['ok-dis'] = { name: 'ok-dis', apply() {} }
  ldrAny.builtins['pend-cons'] = { name: 'pend-cons', inject: ['alpha', 'beta', 'missingX'], apply() {} }
  ldrAny.builtins['err-pkg'] = { name: 'err-pkg', apply() {} }

  ctx.provide('pluginPackages', {
    packageOf(name: string, source: string) {
      if (name === 'cordis:err-pkg') throw new Error('pkg lookup failed')
      if (source === 'file:///app/cordis.yml' && name === 'cordis:ok-act') return { version: '1.4.2' }
      return undefined
    },
  })

  await ldr.create({ id: 'act-1', name: 'cordis:ok-act', config: { secret: 'do-not-export-this' } })
  await ldr.create({ id: 'dis-1', name: 'cordis:ok-dis', disabled: true, config: { secret: 'do-not-export-this' } })
  await ldr.create({ id: 'pend-1', name: 'cordis:pend-cons' })
  await ldr.create({ id: 'act-2', name: 'cordis:iso-prov' })
  await ldr.create({ id: 'err-pkg', name: 'cordis:err-pkg' })
  await ldr.await()

  const snap1 = captureStartupComposition(ctx)
  const throwingEntry = new Proxy({
    id: 'bad-dis',
    options: { name: 'cordis:bad-dis' },
    parent: { tree: { ctx: { baseUrl: undefined } } },
    fiber: undefined,
  }, {
    get(target, prop) {
      if (prop === 'disabled') throw new Error('disabled eval boom')
      return Reflect.get(target, prop)
    },
  })
  const mockCtx = {
    loader: { entries: () => [throwingEntry] },
    reflect: { store: {} },
    get: () => undefined,
  } as unknown as Context
  const badSnap = captureStartupComposition(mockCtx)

  const sortedPlugins = snap1.plugins.map((p) => ({
    id: p.id,
    module: p.module,
    version: p.version,
    state: p.state,
    source: p.source,
    missing: [...p.missing],
  }))
  const sortedServices = snap1.services.map((s) => ({
    consumer: s.consumer,
    service: s.service,
    providers: s.providers.map((pr) => ({ entry: pr.entry, state: pr.state, visibility: pr.visibility })),
  }))

  trace(c, 1, 'real_loader_scopes_errors_and_order', {
    no_secret: !JSON.stringify(snap1).includes('do-not-export-this'),
    plugins: sortedPlugins,
    services: sortedServices,
    omitted_plugins: snap1.omittedPlugins,
    omitted_services: snap1.omittedServices,
    bad_throw_plugin: badSnap.plugins[0] ?? null,
  })

  // Step 2: cap check with 258 entries and 257 missing services
  const manyInject: Record<string, boolean> = {}
  for (let i = 0; i < 257; i += 1) {
    manyInject[`missing${i}`] = true
  }
  const isoSym = Context.isolate
  const capEntries: unknown[] = []
  capEntries.push({
    id: 'pend-many',
    options: { name: 'cordis:many-pend' },
    disabled: false,
    parent: { tree: { ctx: { baseUrl: 'file:///app/cap.yml' } } },
    fiber: {
      state: 0,
      inject: manyInject,
      ctx: {
        get: () => undefined,
        [isoSym]: {},
      },
    },
  })
  capEntries.push({
    id: 'act-first',
    options: { name: 'cordis:ok-idle' },
    disabled: false,
    parent: { tree: { ctx: { baseUrl: 'file:///app/cap.yml' } } },
    fiber: { state: 2, inject: {}, ctx: { get: () => undefined, [isoSym]: {} } },
  })
  for (let i = 0; i < 256; i += 1) {
    capEntries.push({
      id: `dis-${i}`,
      options: { name: 'cordis:ok-idle' },
      disabled: true,
      parent: { tree: { ctx: { baseUrl: 'file:///app/cap.yml' } } },
      fiber: undefined,
    })
  }
  const ctx2 = {
    loader: { entries: () => capEntries },
    reflect: { store: {} },
    get: () => undefined,
  } as unknown as Context

  const snap2 = captureStartupComposition(ctx2)
  const hasActFirstIn256 = snap2.plugins.some((p) => p.id === 'act-first')

  trace(c, 2, 'bounded_caps_and_omission_counts', {
    plugins_len: snap2.plugins.length,
    omitted_plugins: snap2.omittedPlugins,
    services_len: snap2.services.length,
    omitted_services: snap2.omittedServices,
    first_plugin_id: snap2.plugins[0]?.id ?? '',
    last_service: snap2.services[255]?.service ?? '',
    act_first_retained: hasActFirstIn256,
  })

  await ctx.fiber.dispose()
  casePass(c)
}

async function main(): Promise<void> {
  await runCase1()
  await runCase2()
  await runCase3()
  await runCase4()
  rawStdoutLog('ALL_SPEC_PASS|4')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
