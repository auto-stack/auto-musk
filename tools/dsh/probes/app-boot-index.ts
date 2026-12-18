import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import Include, { type PatchOptions } from '@deepseek-ai/cordis-plugin-include'
import Group from '@deepseek-ai/cordis-plugin-group'
import Schema from '@deepseek-ai/schemastery'
import {
  FAIL_LOUD_RELEASE_TIMEOUT_MS,
  PROFILE_PATCH_FILENAME,
  PROFILES_DIR,
  PluginPackages,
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
  type FailLoudEvent,
  type FailLoudProcess,
  type ProfileContext,
} from './rc/packages/boot/app-boot/src/index.ts'
import { collectConfigSchemas } from './rc/packages/boot/app-boot/src/config-schema/collect.ts'
import { getDshRuntimeVersion } from './rc/packages/boot/app-boot/src/plugin-compatibility.ts'

const rawStdoutLog = console.log.bind(console)

function trace(c: string, step: number, op: string, payload: Record<string, unknown>): void {
  rawStdoutLog(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string): void {
  rawStdoutLog(`CASE_PASS|${c}`)
}

function normStr(s: string, root: string): string {
  const rootSlash = root.replaceAll('\\', '/')
  const rootNative = realpathSync.native(root).replaceAll('\\', '/')
  const rootUrl = pathToFileURL(root).href.replace(/\/$/, '')
  const nativeUrl = pathToFileURL(realpathSync.native(root)).href.replace(/\/$/, '')
  return s
    .replaceAll(nativeUrl, 'file://<ROOT>')
    .replaceAll(rootUrl, 'file://<ROOT>')
    .replaceAll('\\', '/')
    .replaceAll(rootNative, '<ROOT>')
    .replaceAll(rootSlash, '<ROOT>')
}

function ensureFile(p: string, content: string): void {
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, content, 'utf8')
}

async function runCase1(): Promise<void> {
  const c = 'case_1_v01_env_patches_and_config_dump'
  const tmp = mkdtempSync(join(tmpdir(), 'p41-c1-'))
  const savedEnv = { ...process.env }
  try {
    const root = realpathSync(tmp)
    const projDir = join(root, 'proj')
    const homeDir = join(root, 'home')
    mkdirSync(projDir, { recursive: true })
    mkdirSync(homeDir, { recursive: true })

    // Step 1: resolveConfigPath, loadEnv, loadLayeredEnv
    const rpNormal = normStr(resolveConfigPath('cordis.yml', undefined, projDir), root)
    const rpReplay = normStr(resolveConfigPath('sub/cordis.yaml', 'replay', projDir), root)
    const rpCustom = normStr(resolveConfigPath('custom.yaml', 'replay', projDir), root)

    const envDir = join(root, 'envdir')
    ensureFile(join(envDir, '.env'), '# comment\nAMBIENT_VAR=from-file\nFILE_VAR="hello world"\nEMPTY_VAR=\n')
    process.env = { AMBIENT_VAR: 'from-ambient' }
    const envWarns: string[] = []
    loadEnv('dsh', envDir, (ln) => envWarns.push(normStr(ln, root)))

    // Trigger loadEnv directory read warning cleanly
    mkdirSync(join(root, 'badenv', '.env'), { recursive: true })
    const badWarns: string[] = []
    loadEnv('dsh', join(root, 'badenv'), (ln) => badWarns.push(normStr(ln, root)))

    // Layered env: home < proj < inherited
    ensureFile(
      join(homeDir, '.env'),
      'INHERITED_K=home\nSHARED_K=home\nHOME_ONLY=h1\nHTTP_PROXY=http://home-proxy\n',
    )
    ensureFile(
      join(projDir, '.env'),
      'INHERITED_K=proj\nSHARED_K=proj\nPROJ_ONLY=p1\n',
    )
    process.env = { DSH_HOME: homeDir, INHERITED_K: 'inherited', EXTRA_AMBIENT: 'e1' }
    const layeredWarns: string[] = []
    const snap = loadLayeredEnv('dsh', projDir, (ln) => layeredWarns.push(normStr(ln, root)))
    trace(c, 1, 'resolve_and_env', {
      rpNormal,
      rpReplay,
      rpCustom,
      envWarnsCount: envWarns.length,
      badWarnPrefix: badWarns.length === 1 && badWarns[0].startsWith('dsh: failed to load .env:'),
      snapInheritedVal: snap.get('INHERITED_K')?.value ?? '',
      snapInheritedSrc: snap.get('INHERITED_K')?.source ?? '',
      snapSharedSrc: snap.get('SHARED_K')?.source ?? '',
      snapHomeOnlySrc: snap.get('HOME_ONLY')?.source ?? '',
      layeredHomeOnly: process.env.HOME_ONLY ?? '',
      layeredShared: process.env.SHARED_K ?? '',
      layeredProjOnly: process.env.PROJ_ONLY ?? '',
      layeredProxy: process.env.HTTP_PROXY ?? '',
      layeredInheritedWins: process.env.INHERITED_K ?? '',
      layeredWarnsCount: layeredWarns.length,
    })

    // Step 2: loadOptionalPatches, loadOverlayPatches, renderConfigDump, mountRootInclude, auditStartupEntries
    const missingOpt = loadOptionalPatches('dsh', join(root, 'missing-opt.yml'))
    const optFile = join(root, 'opt.yml')
    ensureFile(optFile, '- id: base\n  config:\n    x: 2\n')
    const parsedOpt = loadOptionalPatches('dsh', optFile)

    const ovFile = join(root, 'ov.yml')
    ensureFile(ovFile, '- id: base\n  config:\n    y: !!js "1 + 2"\n')
    const parsedOv = loadOverlayPatches('dsh', ovFile)

    let missingOvThrew = false
    try {
      loadOverlayPatches('dsh', join(root, 'missing-ov.yml'))
    } catch {
      missingOvThrew = true
    }

    const cfgFile = join(root, 'cordis.yml')
    ensureFile(
      cfgFile,
      '- id: base\n  name: cordis:group\n  disabled: true\n  config: []\n',
    )
    const dumpLayers: ConfigDumpLayer[] = [
      { label: 'overlay', patches: parsedOv },
      { label: 'ghost', patches: [{ id: 'no-such-row', config: { z: 9 } }] },
    ]
    const dumpWarns: string[] = []
    const dumpText = normStr(renderConfigDump('dsh', cfgFile, dumpLayers, (ln) => dumpWarns.push(normStr(ln, root))), root)

    const ctx = new Context()
    ctx.baseUrl = pathToFileURL(dirname(cfgFile)).href + '/'
    await ctx.plugin(Loader)
    ctx.loader.builtins.group = Group
    const rootEntry = await mountRootInclude(ctx, cfgFile, parsedOpt ?? [], pathToFileURL(cfgFile).href, 'dsh')
    await ctx.loader.await()
    const auditWarns: string[] = []
    await auditStartupEntries(ctx, 'dsh', (ln) => auditWarns.push(normStr(ln, root)))
    await ctx.fiber.dispose()

    trace(c, 2, 'patches_dump_and_audit', {
      missingOptUndef: missingOpt === undefined,
      parsedOptLen: parsedOpt?.length ?? -1,
      parsedOvLen: parsedOv.length,
      missingOvThrew,
      dumpHasExpr: dumpText.includes('!!js'),
      dumpHasBase: dumpText.includes('id: base'),
      dumpWarnsCount: dumpWarns.length,
      dumpWarnHasLabel: dumpWarns.length > 0 && dumpWarns[0].includes('ghost'),
      rootEntryName: rootEntry?.options?.name ?? '',
      auditWarnsCount: auditWarns.length,
    })
    assert.equal(dumpWarns.length, 1)
    casePass(c)
  } finally {
    process.env = savedEnv
    rmSync(tmp, { recursive: true, force: true })
  }
}

async function runCase2(): Promise<void> {
  const c = 'case_2_v02_profile_lifecycle_plugins_and_sanitize'
  const tmp = mkdtempSync(join(tmpdir(), 'p41-c2-'))
  try {
    const root = realpathSync(tmp)
    const home = join(root, 'dsh-home')
    const appDir = join(root, 'app')
    const anchor = join(appDir, 'package.json')
    ensureFile(anchor, JSON.stringify({ name: 'test-app', version: '1.0.0' }))
    const runtimeVer = getDshRuntimeVersion()

    // Install bundle-a into app/node_modules/@test/bundle-a
    const bundleADir = join(appDir, 'node_modules', '@test', 'bundle-a')
    ensureFile(
      join(bundleADir, 'package.json'),
      JSON.stringify({
        name: '@test/bundle-a',
        version: '1.2.0',
        dsh: {
          compatibility: { runtime: `^${runtimeVer}` },
          bundle: { patch: ['patches/base.yml'] },
        },
      }),
    )
    ensureFile(
      join(bundleADir, 'patches', 'base.yml'),
      '- insert:\n    - id: grp\n      name: cordis:group\n      disabled: true\n      config: []\n',
    )

    // Also install a plain non-bundle dependency into profile node_modules for reconcile checks
    const profileDir = resolveProfileDir('dev', home)
    initProfile(profileDir, ['@test/bundle-a'])
    const initManifest = readProfileManifest('dsh', profileDir)

    const plainDepDir = join(profileDir, 'node_modules', '@test', 'plain-dep')
    ensureFile(
      join(plainDepDir, 'package.json'),
      JSON.stringify({ name: '@test/plain-dep', version: '0.5.0' }),
    )
    writeProfileBundles(profileDir, initManifest, ['@test/bundle-a', '@test/missing-bundle'])
    const patchedFile = join(profileDir, PROFILE_PATCH_FILENAME)
    writeFileSync(patchedFile, '- id: grp\n  config: []\n', 'utf8')

    // Redirect stderr briefly to test reportSkippedBundles determinism
    const stderrChunks: string[] = []
    const origWrite = process.stderr.write.bind(process.stderr)
    process.stderr.write = ((chunk: unknown) => {
      stderrChunks.push(normStr(String(chunk), root))
      return true
    }) as typeof process.stderr.write
    let prof = loadProfile('dsh', 'dev', anchor, home)
    try {
      reportSkippedBundles('dsh', prof)
    } finally {
      process.stderr.write = origWrite
    }

    const dirLoaded = loadProfileDirectory('dsh', profileDir, anchor)
    const bManifest = JSON.parse(readFileSync(join(bundleADir, 'package.json'), 'utf8'))
    const patchFiles = bundlePatchFiles(bManifest.dsh.bundle)
    const patchPaths = bundlePatchPaths(bundleADir, bManifest.dsh.bundle).map((p) => normStr(p, root))
    const resolvedBDir = normStr(resolveBundleDir('dsh', '@test/bundle-a', anchor, profileDir), root)

    const telemOn = resolveTelemetryPatch('1', true)
    const telemOff = resolveTelemetryPatch(undefined, true)
    const pCtx: ProfileContext = {
      name: 'dev',
      dir: profileDir,
      patchPath: prof.patchPath,
      installAnchor: anchor,
      cwd: appDir,
      home,
      startedBundles: ['@test/bundle-a'],
      overlays: [[{ id: 'grp', disabled: true }]],
      telemetryDisabledEnv: '1',
    }
    const bPatches = readBundlePatches('dsh', pCtx, prof)
    const pPatches = readProfilePatches('dsh', pCtx, prof)
    const composedWarns: string[] = []
    const composed = composeEntries([bPatches, pPatches], (m) => composedWarns.push(m))

    const rtRes = await createRuntimeResolution({ installAnchor: anchor, profile: prof, home })
    removeLinkProjections(profileDir)

    trace(c, 1, 'profile_init_manifest_compose', {
      profilesDirConst: PROFILES_DIR,
      patchFileConst: PROFILE_PATCH_FILENAME,
      profileDirNorm: normStr(profileDir, root),
      initBundles: initManifest.dsh?.profile?.bundles ?? [],
      layersLen: prof.layers.length,
      dirLoadedLayers: dirLoaded.layers.length,
      skippedLen: prof.skippedBundles.length,
      skippedPkg: prof.skippedBundles[0]?.packageName ?? '',
      stderrSkippedLines: stderrChunks.length,
      patchFiles,
      patchPaths,
      resolvedBDir,
      telemId: telemOn?.id ?? '',
      telemOffUndef: telemOff === undefined,
      bPatchesLen: bPatches.length,
      pPatchesLen: pPatches.length,
      composedLen: composed.length,
      rtEntriesLen: rtRes.entries.length,
    })

    // Step 2: profile-plugins, recomposeProfile, reconcileProfilePatches, sanitizeProfile
    // Add plain dep to profile manifest dependencies for inventory/reconcile check
    const curManifest = readProfileManifest('dsh', profileDir)
    writeProfileManifest(profileDir, {
      ...curManifest,
      dependencies: { '@test/plain-dep': '^0.5.0' },
    })
    const inv = readProfilePlugins({ binName: 'dsh', profileDir, installAnchor: anchor })
    const rec = reconcileProfilePlugins({
      binName: 'dsh',
      profileDir,
      installAnchor: anchor,
      before: { manifest: curManifest, dependencies: [] },
      preserveDisabled: false,
    })

    // Mount root include + PluginPackages and run recomposeProfile + reconcileProfilePatches
    const rootCfg = join(root, 'boot.yml')
    ensureFile(rootCfg, '[]\n')
    const allPatches: PatchOptions[] = [...bPatches, ...pPatches]
    const ctx = new Context()
    ctx.baseUrl = pathToFileURL(dirname(rootCfg)).href + '/'
    await ctx.plugin(Loader)
    ctx.loader.builtins.group = Group
    await ctx.plugin(PluginPackages, { resolution: rtRes })
    await mountRootInclude(ctx, rootCfg, [], pathToFileURL(rootCfg).href, 'dsh')
    const recRes = await recomposeProfile(ctx, allPatches, 'dsh', { requiredIds: [] })
    const missingReq = await reconcileProfilePatches(ctx, allPatches, 'dsh', [])
    await ctx.fiber.dispose()

    // Sanitize: write corrupt cordis.patch.yml and invalid bundle, sanitize restores bundles and backs up patch file
    writeFileSync(patchedFile, 'bad: [unterminated', 'utf8')
    const bakPath = sanitizeProfile('dsh', profileDir, ['@test/bundle-a'])
    const afterSan = readProfileManifest('dsh', profileDir)

    trace(c, 2, 'plugins_reconcile_recompose_sanitize', {
      invDepNames: inv.dependencies.map((d) => `${d.name}:${d.bundle}:${d.enabled}`),
      addedPlain: rec.addedPlainDependencies,
      recompWarnings: recRes.warnings.length,
      missingReq,
      sanitizedBackupCreated: Boolean(bakPath && existsSync(bakPath) && normStr(bakPath, root).includes('.bak')),
      sanitizedBundles: afterSan.dsh?.profile?.bundles ?? [],
      patchRemoved: !existsSync(patchedFile),
    })
    casePass(c)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

async function runCase3(): Promise<void> {
  const c = 'case_3_v03_plugin_packages_service_and_config_schema'
  const tmp = mkdtempSync(join(tmpdir(), 'p41-c3-'))
  try {
    const root = realpathSync(tmp)
    const home = join(root, 'dsh-home')
    const appDir = join(root, 'app')
    const anchor = join(appDir, 'package.json')
    ensureFile(
      anchor,
      JSON.stringify({
        name: 'svc-app',
        version: '1.0.0',
        dependencies: { '@test/plug-a': '*', '@test/plug-b': '*' },
      }),
    )
    const runtimeVer = getDshRuntimeVersion()

    const plugADir = join(appDir, 'node_modules', '@test', 'plug-a')
    ensureFile(
      join(plugADir, 'package.json'),
      JSON.stringify({
        name: '@test/plug-a',
        version: '1.0.0',
        exports: './index.mjs',
        dsh: { displayName: { en: 'Plug A' } },
      }),
    )
    ensureFile(join(plugADir, 'index.mjs'), 'export function apply() {}\n')

    const profileDir = resolveProfileDir('svc', home)
    initProfile(profileDir, [])
    const profile = loadProfile('dsh', 'svc', anchor, home)
    const res1 = await createRuntimeResolution({ installAnchor: anchor, profile, home })

    const ctx = new Context()
    await ctx.plugin(PluginPackages, { resolution: res1 })
    const svc = ctx.get('pluginPackages') as PluginPackages
    const parentUrl = pathToFileURL(join(profileDir, 'cordis.yml')).href
    const p1 = svc.packageOf('@test/plug-a', parentUrl)
    const m1 = svc.metaOf('@test/plug-a', parentUrl)
    const resEntriesBeforeRefresh = svc.resolution?.entries.length ?? -1

    // Install plug-b and refresh
    const plugBDir = join(appDir, 'node_modules', '@test', 'plug-b')
    ensureFile(
      join(plugBDir, 'package.json'),
      JSON.stringify({ name: '@test/plug-b', version: '2.0.0', exports: './index.mjs' }),
    )
    ensureFile(join(plugBDir, 'index.mjs'), 'export function apply() {}\n')
    svc.replace(res1)
    await svc.refresh()
    const resEntriesAfterRefresh = svc.resolution?.entries.length ?? -1
    const p2 = svc.packageOf('@test/plug-b', parentUrl)
    await ctx.fiber.dispose()

    trace(c, 1, 'plugin_packages_service', {
      hasSvc: Boolean(svc),
      p1Name: p1?.name ?? '',
      p1Ver: p1?.version ?? '',
      m1DisplayEn: (m1?.displayName as Record<string, string> | undefined)?.en ?? '',
      resEntriesBeforeRefresh,
      resEntriesAfterRefresh,
      p2Name: p2?.name ?? '',
      p2Ver: p2?.version ?? '',
    })

    // Step 2: collectConfigSchemas + generateConfigSchema
    const bundleDir = join(appDir, 'node_modules', '@test', 'cfg-bundle')
    ensureFile(
      join(bundleDir, 'package.json'),
      JSON.stringify({
        name: '@test/cfg-bundle',
        version: '1.0.0',
        dependencies: { '@test/cfg-plug': '*' },
        dsh: {
          compatibility: { runtime: `^${runtimeVer}` },
          bundle: { patch: ['bundle.yml'] },
        },
      }),
    )
    ensureFile(
      join(bundleDir, 'bundle.yml'),
      '- insert:\n    - id: cfg1\n      name: "@test/cfg-plug"\n      config:\n        host: "0.0.0.0"\n',
    )
    ;(globalThis as Record<string, unknown>).__P41_CFG_SCHEMA = Schema.object({
      host: Schema.string().default('127.0.0.1'),
      port: Schema.number().default(8080),
    })
    const cfgPlugDir = join(bundleDir, 'node_modules', '@test', 'cfg-plug')
    ensureFile(
      join(cfgPlugDir, 'package.json'),
      JSON.stringify({ name: '@test/cfg-plug', version: '1.0.0', exports: './index.mjs' }),
    )
    ensureFile(
      join(cfgPlugDir, 'index.mjs'),
      'export const Config = globalThis.__P41_CFG_SCHEMA\nexport function apply() {}\n',
    )

    const prof2Dir = resolveProfileDir('cfg', home)
    initProfile(prof2Dir, ['@test/cfg-bundle', '@test/absent-bundle'])
    const prof2 = loadProfile('dsh', 'cfg', anchor, home)
    const dumpGen = await generateConfigSchema(prof2, [prof2.layers[0]?.patches ?? []], anchor)
    const res2 = await createRuntimeResolution({ installAnchor: anchor, profile: prof2, home })
    const dumpColl = await collectConfigSchemas(
      prof2,
      [{ id: 'g', name: 'cordis:group', group: true, config: [{ id: 'cfg1', name: '@test/cfg-plug' }] }],
      res2,
    )

    const genEntry0 = dumpGen['x-cordis'].entries[0]
    const collEntry1 = dumpColl['x-cordis'].entries[1]
    trace(c, 2, 'config_schema_collect_and_generate', {
      genEntriesLen: dumpGen['x-cordis'].entries.length,
      genEntry0Status: genEntry0?.status ?? '',
      genEntry0HasRef: Boolean(genEntry0?.configRef),
      genDiagsLen: dumpGen['x-cordis'].diagnostics.length,
      collEntriesLen: dumpColl['x-cordis'].entries.length,
      collEntry1Status: collEntry1?.status ?? '',
      collEntry1HasRef: Boolean(collEntry1?.configRef),
      hasEntryListDef: Boolean(dumpGen.$defs?.entryList),
    })
    casePass(c)
  } finally {
    delete (globalThis as Record<string, unknown>).__P41_CFG_SCHEMA
    rmSync(tmp, { recursive: true, force: true })
  }
}

async function runCase4(): Promise<void> {
  const c = 'case_4_v04_boot_lifecycle_and_fail_loud'
  const tmp = mkdtempSync(join(tmpdir(), 'p41-c4-'))
  try {
    const root = realpathSync(tmp)
    // Step 1: boot success + dispose
    const goodPlug = join(root, 'good-plugin.mjs')
    ensureFile(
      goodPlug,
      'export const name = "good-plug"\nexport function apply(ctx, cfg) { ctx.set("goodTag", cfg?.tag ?? "") }\n',
    )
    const okCfg = join(root, 'cordis.yml')
    ensureFile(
      okCfg,
      '- id: g1\n  name: "./good-plugin.mjs"\n  config:\n    tag: ok-41\n',
    )
    let prepared = false
    const ctxOk = await boot('dsh', okCfg, undefined, () => {
      prepared = true
    })
    const entriesOk = Array.from(ctxOk.loader.entries(), (e) => `${e.options.id}:${e.options.name}`)
    const hasRoot = Boolean(ctxOk.root)
    const hasLoader = Boolean(ctxOk.loader)
    await ctxOk.fiber.dispose()
    const hasLoaderAfterDispose = Boolean(ctxOk.loader)

    // Exercise HostResolvedRootInclude (`bareModuleBaseUrl` resolving bare package specifiers alongside relative paths)
    const hostAppDir = join(root, 'host-app')
    ensureFile(join(hostAppDir, 'package.json'), JSON.stringify({ name: 'host-app', version: '1.0.0' }))
    const barePlugDir = join(hostAppDir, 'node_modules', '@test', 'host-bare-plug')
    ensureFile(
      join(barePlugDir, 'package.json'),
      JSON.stringify({ name: '@test/host-bare-plug', version: '1.0.0', exports: './index.mjs' }),
    )
    ensureFile(
      join(barePlugDir, 'index.mjs'),
      'export const name = "host-bare-plug"\nexport function apply(ctx) { ctx.provide("hostBareTag", "bare-ok") }\n',
    )
    const bareCfg = join(root, 'external', 'cordis.yml')
    ensureFile(
      bareCfg,
      '- id: hb1\n  name: "@test/host-bare-plug"\n- id: hr1\n  name: "../good-plugin.mjs"\n  config:\n    tag: rel-ok\n',
    )
    const ctxBare = await boot('dsh', bareCfg, undefined, undefined, pathToFileURL(join(hostAppDir, 'package.json')).href)
    const bareEntries = Array.from(ctxBare.loader.entries())
    const bareEntriesCount = bareEntries.length
    const bareActiveCount = bareEntries.filter((e) => e.fiber?.state === 2).length
    const barePlugLoaded = (ctxBare as unknown as { get(k: string): unknown }).get('hostBareTag') === 'bare-ok'
    await ctxBare.fiber.dispose()

    trace(c, 1, 'boot_success_and_startup_audit', {
      prepared,
      failLoudTimeoutMs: FAIL_LOUD_RELEASE_TIMEOUT_MS,
      hasRoot,
      hasLoader,
      hasLoaderAfterDispose,
      entriesCount: entriesOk.length,
      bareEntriesCount,
      bareActiveCount,
      barePlugLoaded,
    })

    // Step 2: boot failure (StartupError) + installFailLoud
    const failPlug = join(root, 'fail-plugin.mjs')
    ensureFile(
      failPlug,
      'export const name = "fail-plug"\nexport function apply() { throw new Error("plugin init boom") }\n',
    )
    const badCfg = join(root, 'bad-cordis.yml')
    ensureFile(
      badCfg,
      '- id: agent-loop\n  name: "./fail-plugin.mjs"\n',
    )
    let caughtName = ''
    let caughtIsStartup = false
    let enumKeysHasStartup = true
    let enumKeysHasComposition = true
    let enumKeysHasEntries = true
    let cfgPathNorm = ''
    let compPluginsLen = -1
    try {
      await boot('dsh', badCfg)
    } catch (err) {
      if (err instanceof StartupError) {
        caughtIsStartup = true
        caughtName = err.name
        const keys = Object.keys(err)
        enumKeysHasStartup = keys.includes('startup')
        enumKeysHasComposition = keys.includes('composition')
        enumKeysHasEntries = keys.includes('entries')
        cfgPathNorm = normStr(err.startup?.configurationPath ?? '', root)
        compPluginsLen = err.composition?.plugins?.length ?? 0
      }
    }

    const listeners = new Map<FailLoudEvent, Set<(err: unknown) => void>>()
    const procStderr: string[] = []
    let exitCode = -1
    const mockProc: FailLoudProcess = {
      on(ev, fn) {
        let s = listeners.get(ev)
        if (!s) {
          s = new Set()
          listeners.set(ev, s)
        }
        s.add(fn)
        return mockProc
      },
      off(ev, fn) {
        listeners.get(ev)?.delete(fn)
        return mockProc
      },
      stderr: {
        write(chunk) {
          procStderr.push(String(chunk))
          return true
        },
      },
      exit(code?: number) {
        exitCode = code ?? 0
        return undefined as never
      },
    }
    let released = false
    const unsub = installFailLoud('dsh', mockProc, () => {
      released = true
    })
    const activeBefore = listeners.get('unhandledRejection')?.size ?? 0
    for (const h of Array.from(listeners.get('unhandledRejection') ?? [])) {
      h(new Error('async boom'))
    }
    await new Promise((r) => setTimeout(r, 15))
    unsub()
    const activeAfter = listeners.get('unhandledRejection')?.size ?? 0

    trace(c, 2, 'boot_failure_and_fail_loud', {
      caughtIsStartup,
      caughtName,
      enumKeysHasStartup,
      enumKeysHasComposition,
      enumKeysHasEntries,
      cfgPathNorm,
      compPluginsLen,
      activeBefore,
      activeAfter,
      released,
      exitCode,
      stderrPrefix: procStderr.length === 1 && procStderr[0].includes('dsh: fatal load failure:') && procStderr[0].includes('async boom'),
    })
    casePass(c)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

async function main(): Promise<void> {
  await runCase1()
  await runCase2()
  await runCase3()
  await runCase4()
  rawStdoutLog('ALL_SPEC_PASS|4')
}

await main()
