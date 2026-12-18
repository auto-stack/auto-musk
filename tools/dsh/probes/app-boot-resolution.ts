import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { getEnvironmentData } from 'node:worker_threads'
import { Context } from '@deepseek-ai/cordis'
import { realModuleDirectory, realModuleFile } from './rc/packages/boot/app-boot/src/profile-resolution/legacy-links.ts'
import {
  ResolutionRestartRequired,
  barePackageName,
  installRuntimeInterception,
  registerWorkerResolution,
} from './rc/packages/boot/app-boot/src/profile-resolution/resolver.ts'
import { readPluginMeta, resolvePluginResource } from './rc/packages/boot/app-boot/src/package-meta.ts'
import { prepareProfileEntries, prepareProfilePatches } from './rc/packages/boot/app-boot/src/compatibility-preflight.ts'
import { PROFILE_COMPATIBILITY_FILENAME, getDshRuntimeVersion } from './rc/packages/boot/app-boot/src/index.ts'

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
  return s
    .replaceAll('\\', '/')
    .replaceAll(rootNative, '<ROOT>')
    .replaceAll(rootSlash, '<ROOT>')
}

function ensureFile(p: string, content: string | Buffer): void {
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, content)
}

function runCase1(): void {
  const c = 'case_1_v01_legacy_links_and_bare_package_name'
  const tmp = mkdtempSync(join(tmpdir(), 'p40-c1-'))
  try {
    const root = realpathSync(tmp)
    const targetDir = join(root, 'real-mod')
    const targetFile = join(targetDir, 'index.js')
    ensureFile(targetFile, '// ok\n')
    const aliasDir = join(root, 'alias-mod')
    symlinkSync(targetDir, aliasDir, process.platform === 'win32' ? 'junction' : 'dir')

    const nonPkgDir = normStr(realModuleDirectory(aliasDir), root)
    const nonPkgFile = normStr(realModuleFile(join(aliasDir, 'index.js')), root)

    const prevPkg = Object.getOwnPropertyDescriptor(process, 'pkg')
    Object.defineProperty(process, 'pkg', { configurable: true, value: {} })
    let pkgDir = ''
    let pkgFile = ''
    try {
      pkgDir = normStr(realModuleDirectory(aliasDir), root)
      pkgFile = normStr(realModuleFile(join(aliasDir, 'index.js')), root)
    } finally {
      if (prevPkg === undefined) Reflect.deleteProperty(process, 'pkg')
      else Object.defineProperty(process, 'pkg', prevPkg)
    }
    trace(c, 1, 'legacy_links_matrix', {
      nonPkgDir,
      nonPkgFile,
      pkgDir,
      pkgFile,
    })

    const inputs = [
      '',
      './rel',
      '../up',
      '/abs',
      '\\win',
      '#imp',
      'node:fs',
      'fs',
      'fs/promises',
      'react',
      'react/jsx-runtime',
      '@',
      '@scope/pkg',
      '@scope/pkg/sub/file',
    ]
    trace(c, 2, 'bare_package_classification', {
      results: inputs.map(x => barePackageName(x) ?? null),
    })
    casePass(c)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

function runCase2(): void {
  const c = 'case_2_v02_resolver_routing_replace_and_workers'
  const tmp = mkdtempSync(join(tmpdir(), 'p40-c2-'))
  try {
    const root = realpathSync(tmp)
    const profilesDir = join(root, 'profiles')
    const activeProfile = join(profilesDir, 'active')
    const otherProfile = join(profilesDir, 'other')
    mkdirSync(activeProfile, { recursive: true })
    mkdirSync(otherProfile, { recursive: true })

    ensureFile(join(root, 'bundle', 'package.json'), JSON.stringify({ name: 'bundle', dependencies: { 'shared-mod': '1.0.0', 'profile-mod': '1.0.0' } }))
    ensureFile(join(root, 'bundle', 'node_modules', 'shared-mod', 'package.json'), JSON.stringify({
      name: 'shared-mod', version: '1.0.0', exports: { '.': './index.mjs', './pkg': './sub.cjs', './package.json': './package.json' },
    }))
    ensureFile(join(root, 'bundle', 'node_modules', 'shared-mod', 'index.mjs'), 'export default 1\n')
    ensureFile(join(root, 'bundle', 'node_modules', 'shared-mod', 'sub.cjs'), 'module.exports = 2\n')

    ensureFile(join(root, 'bundle', 'node_modules', 'profile-mod', 'package.json'), JSON.stringify({ name: 'profile-mod', version: '1.0.0' }))
    ensureFile(join(root, 'bundle', 'node_modules', 'profile-mod', 'index.mjs'), 'export default 3\n')

    ensureFile(join(activeProfile, 'package.json'), JSON.stringify({
      name: 'self-pkg', imports: { '#alias': 'shared-mod/package.json' }, exports: { '.': './index.mjs' },
    }))
    ensureFile(join(activeProfile, 'index.mjs'), '')
    ensureFile(join(otherProfile, 'entry.mjs'), '')

    ensureFile(join(activeProfile, 'node_modules', 'local-override', 'package.json'), JSON.stringify({ name: 'local-override' }))
    ensureFile(join(root, 'node_modules', 'local-override', 'package.json'), JSON.stringify({ name: 'local-override' }))
    ensureFile(join(root, 'node_modules', 'ancestor-only', 'package.json'), JSON.stringify({ name: 'ancestor-only' }))

    const linkedExt = join(root, 'linked-ext')
    ensureFile(join(linkedExt, 'package.json'), JSON.stringify({ name: 'linked-plugin', peerDependencies: { 'shared-mod': '*' } }))
    ensureFile(join(linkedExt, 'index.mjs'), '')

    const initialRes = {
      profilesDir,
      profileDir: activeProfile,
      localPackageNames: ['local-override'],
      linkedRoots: [{ name: 'linked-ext', realPath: linkedExt }],
      entries: [
        {
          name: 'shared-mod',
          packageDir: join(root, 'bundle', 'node_modules', 'shared-mod'),
          version: '1.0.0',
          declarer: join(root, 'bundle', 'package.json'),
          scope: 'installation' as const,
        },
        {
          name: 'profile-mod',
          packageDir: join(root, 'bundle', 'node_modules', 'profile-mod'),
          version: '1.0.0',
          declarer: join(root, 'bundle', 'package.json'),
          scope: 'profile' as const,
        },
      ],
    }

    const activeURL = pathToFileURL(join(activeProfile, 'index.mjs')).href
    const otherURL = pathToFileURL(join(otherProfile, 'entry.mjs')).href
    const linkedURL = pathToFileURL(join(linkedExt, 'index.mjs')).href
    const outsideURL = pathToFileURL(join(root, 'outside.mjs')).href

    const reg = installRuntimeInterception(initialRes)
    try {
      const reqActive = createRequire(join(activeProfile, 'index.mjs'))
      trace(c, 1, 'profile_and_linked_routing', {
        sharedActive: normStr(reg.packageDir('shared-mod', activeURL) ?? '', root),
        sharedOther: normStr(reg.packageDir('shared-mod', otherURL) ?? '', root),
        profileActive: normStr(reg.packageDir('profile-mod', activeURL) ?? '', root),
        profileOther: reg.packageDir('profile-mod', otherURL) ?? null,
        localActive: normStr(reg.packageDir('local-override', activeURL) ?? '', root),
        ancestorActive: normStr(reg.packageDir('ancestor-only', activeURL) ?? '', root),
        linkedShared: normStr(reg.packageDir('shared-mod', linkedURL) ?? '', root),
        linkedProfile: reg.packageDir('profile-mod', linkedURL) ?? null,
        outsideShared: reg.packageDir('shared-mod', outsideURL) ?? null,
        cjsSubpath: normStr(reqActive.resolve('shared-mod/pkg'), root),
        esmAlias: normStr(resolvePluginResource('#alias', activeURL), root),
      })

      let scopeErr = false
      try {
        reg.replace({ ...initialRes, profilesDir: join(root, 'other-profiles') })
      } catch (e) {
        scopeErr = e instanceof Error && e.message.includes('cannot change its profile scope')
      }

      let restartErrName = ''
      try {
        reg.replace({
          ...initialRes,
          entries: [
            {
              name: 'shared-mod',
              packageDir: join(root, 'bundle', 'node_modules', 'shared-mod'),
              version: '2.0.0',
              declarer: join(root, 'bundle', 'package.json'),
              scope: 'installation',
            },
          ],
        })
      } catch (e) {
        assert.ok(e instanceof ResolutionRestartRequired)
        restartErrName = e.name
      }

      let localErrName = ''
      try {
        reg.replace({
          ...initialRes,
          localPackageNames: ['local-override', 'shared-mod'],
        })
      } catch (e) {
        localErrName = e instanceof ResolutionRestartRequired ? e.name : 'other'
      }

      // Valid replace removing profile-mod
      reg.replace({
        ...initialRes,
        entries: [initialRes.entries[0]!],
      })
      const afterRemoveProfile = reg.packageDir('profile-mod', activeURL) ?? null
      const afterKeepShared = normStr(reg.packageDir('shared-mod', activeURL) ?? '', root)

      const workerRestore = registerWorkerResolution(initialRes)
      const envHit = getEnvironmentData('@deepseek-ai/dsh-app-boot/profile-resolution') as { resolution?: { profilesDir?: string } } | undefined
      const envSeen = envHit?.resolution?.profilesDir === profilesDir
      workerRestore()
      const envAfterRestore = getEnvironmentData('@deepseek-ai/dsh-app-boot/profile-resolution') === undefined

      trace(c, 2, 'replace_relocate_errors_and_worker', {
        scopeErr,
        restartErrName,
        localErrName,
        afterRemoveProfile,
        afterKeepShared,
        envSeen,
        envAfterRestore,
      })
    } finally {
      reg.dispose()
    }
    casePass(c)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

function runCase3(): void {
  const c = 'case_3_v03_package_meta_locales_and_icons'
  const tmp = mkdtempSync(join(tmpdir(), 'p40-c3-'))
  try {
    const root = realpathSync(tmp)
    const dir = join(root, 'node_modules', 'localized')
    const parentURL = pathToFileURL(join(root, 'entry.mjs')).href
    ensureFile(join(dir, 'package.json'), JSON.stringify({
      name: 'localized',
      description: 'Pkg desc',
      type: 'module',
      icon: './art/logo.svg',
      exports: {
        '.': './index.js',
        './package.json': './package.json',
        './locale/*.json': './locale/*.json',
        './search/locale/*.json': './search-locale/*.json',
        './search/package.json': './broken.json',
      },
    }))
    ensureFile(join(dir, 'broken.json'), '{')
    ensureFile(join(dir, 'art', 'logo.svg'), '<svg/>')
    ensureFile(join(dir, 'locale', 'en.json'), JSON.stringify({ meta: { title: 'Root Title', description: 'Root Desc' } }))
    ensureFile(join(dir, 'locale', 'zh.json'), JSON.stringify({ meta: { title: '根标题' } }))
    ensureFile(join(dir, 'locale', 'pt-BR.json'), JSON.stringify({ meta: { description: 'Desc PT' } }))
    ensureFile(join(dir, 'locale', 'notes.txt'), 'ignored')
    ensureFile(join(dir, 'search-locale', 'zh.json'), JSON.stringify({ meta: { description: '子描述' } }))
    ensureFile(join(dir, 'search-locale', 'en.json'), JSON.stringify({ meta: { title: 'Search' } }))

    const nonPkg = readPluginMeta('./rel.js', parentURL) ?? null
    const absent = readPluginMeta('missing-pkg', parentURL) ?? null
    const rootMeta = readPluginMeta('localized', parentURL)
    const searchMeta = readPluginMeta('localized/search', parentURL)

    // Fallback test package
    const fbDir = join(root, 'node_modules', 'fb-pkg')
    ensureFile(join(fbDir, 'package.json'), JSON.stringify({
      name: 'fb-pkg',
      description: 'Fallback introduction',
      exports: { './locale/*.json': './locale/*.json', './package.json': './package.json' },
    }))
    ensureFile(join(fbDir, 'locale', 'en.json'), JSON.stringify({ meta: { title: 'FB Title' } }))
    ensureFile(join(fbDir, 'locale', 'zh.json'), JSON.stringify({ meta: { description: '回退中文' } }))
    const fbMeta = readPluginMeta('fb-pkg', parentURL)

    trace(c, 1, 'meta_locales_and_fallbacks', {
      nonPkg,
      absent,
      rootMeta,
      searchMeta,
      fbMeta,
    })

    // Validation & icon errors
    const errDir = join(root, 'node_modules', 'err-pkg')
    ensureFile(join(errDir, 'package.json'), JSON.stringify({
      name: 'err-pkg',
      exports: { './locale/*.json': './locale/*.json', './package.json': './package.json', './icon': './art/ext.png' },
    }))
    ensureFile(join(errDir, 'locale', 'en.json'), JSON.stringify({ meta: { title: 'Ok' } }))
    ensureFile(join(errDir, 'locale', 'not_a_lang.json'), JSON.stringify({ meta: { title: 'Bad' } }))
    const badLocaleErr = normStr(readPluginMeta('err-pkg', parentURL)?.error ?? '', root)

    rmSync(join(errDir, 'locale', 'not_a_lang.json'))
    ensureFile(join(root, 'outside.svg'), 'out')
    ensureFile(join(errDir, 'package.json'), JSON.stringify({
      name: 'err-pkg',
      icon: '../outside.svg',
      exports: { './package.json': './package.json' },
    }))
    const escapeErr = normStr(readPluginMeta('err-pkg', parentURL)?.error ?? '', root)

    ensureFile(join(errDir, 'art', 'bad.gif'), 'gif')
    ensureFile(join(errDir, 'package.json'), JSON.stringify({
      name: 'err-pkg',
      icon: './art/bad.gif',
      exports: { './package.json': './package.json' },
    }))
    const gifErr = normStr(readPluginMeta('err-pkg', parentURL)?.error ?? '', root)

    ensureFile(join(errDir, 'big.png'), 'x'.repeat(256 * 1024 + 1))
    ensureFile(join(errDir, 'package.json'), JSON.stringify({
      name: 'err-pkg',
      icon: './big.png',
      exports: { './package.json': './package.json' },
    }))
    const bigErr = normStr(readPluginMeta('err-pkg', parentURL)?.error ?? '', root)

    const dirPkgDir = join(root, 'node_modules', 'dir-icon-pkg')
    mkdirSync(join(dirPkgDir, 'dir-icon.svg'), { recursive: true })
    ensureFile(join(dirPkgDir, 'package.json'), JSON.stringify({
      name: 'dir-icon-pkg',
      exports: { './icon': './dir-icon.svg' },
    }))
    const dirIconHasErr = (readPluginMeta('dir-icon-pkg', parentURL)?.error ?? '').includes('Directory import')

    const badExpDir = join(root, 'node_modules', 'bad-export-pkg')
    ensureFile(join(badExpDir, 'package.json'), JSON.stringify({
      name: 'bad-export-pkg',
      exports: { './locale/*.json': '../outside/*.json' },
    }))
    const badExportHasErr = (readPluginMeta('bad-export-pkg', parentURL)?.error ?? '').includes('Invalid "exports" target')

    trace(c, 2, 'meta_validation_and_icon_errors', {
      badLocaleErr,
      escapeErr,
      gifErr,
      bigErr,
      dirIconHasErr,
      badExportHasErr,
    })
    casePass(c)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

function runCase4(): void {
  const c = 'case_4_v04_compatibility_preflight_entries_and_patches'
  const tmp = mkdtempSync(join(tmpdir(), 'p40-c4-'))
  try {
    const root = realpathSync(tmp)
    const runtime = getDshRuntimeVersion()
    ensureFile(join(root, 'cordis.yml'), '[]\n')
    const base = pathToFileURL(join(root, 'cordis.yml')).href
    ensureFile(join(root, 'node_modules', 'allowed-plugin', 'package.json'), JSON.stringify({ name: 'allowed-plugin', version: '1.0.0' }))
    ensureFile(join(root, 'node_modules', 'denied-plugin', 'package.json'), JSON.stringify({
      name: 'denied-plugin', version: '1.0.0', peerDependencies: { '@deepseek-ai/dsh-test': '^9.0.0' },
    }))
    ensureFile(join(root, 'node_modules', 'exempted-plugin', 'package.json'), JSON.stringify({
      name: 'exempted-plugin', version: '1.0.0', peerDependencies: { '@deepseek-ai/dsh-test': '^9.0.0' },
    }))
    ensureFile(join(root, 'node_modules', 'malformed-plugin', 'package.json'), JSON.stringify({
      name: 'malformed-plugin', version: '1.0.0', peerDependencies: ['@deepseek-ai/dsh'],
    }))
    ensureFile(join(root, 'aliased', 'package.json'), JSON.stringify({
      name: 'denied-plugin', version: '1.0.0', peerDependencies: { '@deepseek-ai/dsh-test': '^9.0.0' },
    }))
    ensureFile(join(root, 'aliased', 'index.mjs'), 'export function apply() {}\n')
    ensureFile(join(root, 'package.json'), JSON.stringify({
      name: 'preflight-profile', private: true, type: 'module', imports: { '#denied': './aliased/index.mjs' },
    }))
    ensureFile(join(root, PROFILE_COMPATIBILITY_FILENAME), JSON.stringify({
      'exempted-plugin@1.0.0': [runtime],
      'broken@*': [runtime],
    }))
    const deniedIncFile = join(root, 'denied.cordis.yml')
    ensureFile(deniedIncFile, '- id: nested-denied\n  name: denied-plugin\n')
    const innerYml = join(root, 'inner.cordis.yml')
    const outerYml = join(root, 'outer.cordis.yml')
    ensureFile(innerYml, `- id: nested\n  name: cordis:include\n  config: { path: ${JSON.stringify(outerYml)} }\n`)
    ensureFile(outerYml, `- id: outer\n  name: cordis:include\n  config: { path: ${JSON.stringify(innerYml)} }\n`)

    const ctx = new Context()
    ctx.provide('profileContext', {
      name: 'preflight',
      dir: root,
      patchPath: join(root, 'cordis.patch.yml'),
      installAnchor: join(root, 'package.json'),
      cwd: root,
      home: root,
      startedBundles: [],
      overlays: [],
      telemetryDisabledEnv: undefined,
    })
    const loggerWarns: string[] = []
    ctx.logger.exporter({
      levels: { default: 3 },
      export(message) {
        if (message.type === 'warn' || message.type === 'error') loggerWarns.push(String(message.args[0]))
      },
    })

    const capturedStderr: string[] = []
    const origStderr = process.stderr.write.bind(process.stderr)
    process.stderr.write = ((chunk: unknown) => {
      capturedStderr.push(normStr(String(chunk), root))
      return true
    }) as typeof process.stderr.write
    try {
      const missingYml = join(root, 'missing-init.cordis.yml')
      const rows = prepareProfileEntries(ctx, [
        { id: 'r-ok', name: 'allowed-plugin' },
        { id: 'r-ex', name: 'exempted-plugin' },
        { id: 'r-bad', name: 'denied-plugin' },
        { id: 'r-mal', name: 'malformed-plugin' },
        { id: 'r-alias', name: '#denied' },
        {
          id: 'r-grp',
          name: 'cordis:group',
          group: true,
          config: [
            { id: 'g-ok', name: 'allowed-plugin' },
            { id: 'g-bad', name: 'denied-plugin' },
          ],
        },
        { id: 'r-inc-bad', name: 'cordis:include', config: { path: pathToFileURL(deniedIncFile).href } },
        { id: 'r-inc-cyc', name: 'cordis:include', config: { path: innerYml } },
        { id: 'r-inc-init', name: 'cordis:include', config: { path: missingYml, initial: [{ id: 'init-d', name: 'denied-plugin' }] } },
        { id: 'r-miss', name: './missing.mjs' },
      ], base, 'dsh')

      trace(c, 1, 'preflight_entries_group_include_and_aliases', {
        rowsSummary: rows.map(r => ({
          id: r.id ?? null,
          disabled: r.disabled ?? null,
          group: r.group ?? null,
        })),
        stderrCount: capturedStderr.length,
        stderrJoined: capturedStderr.join(''),
      })

      capturedStderr.length = 0
      const patRes = prepareProfilePatches(ctx, [
        { insert: [{ id: 'p-ok', name: 'allowed-plugin' }, { id: 'p-bad', name: 'denied-plugin' }] },
        { id: 'absent-target', disabled: true },
      ], base, 'dsh')
      const emptyPatRes = prepareProfilePatches(ctx, [{ id: 'absent-2', disabled: true }], base, 'dsh')

      const unrelated = new Context()
      const passThrough = prepareProfileEntries(unrelated, [{ id: 'raw', name: 'denied-plugin' }], undefined)
      let missingBaseThrew = false
      try {
        prepareProfileEntries(ctx, [{ id: 'x', name: 'allowed-plugin' }], undefined)
      } catch (e) {
        missingBaseThrew = e instanceof Error && e.message.includes('requires a resolution base')
      }

      const patchInsert = (patRes[0] as { insert?: Array<{ id?: string; disabled?: boolean }> } | undefined)?.insert ?? []
      trace(c, 2, 'preflight_patches_and_non_profile_passthrough', {
        patchSummary: patchInsert.map(r => ({ id: r.id ?? null, disabled: r.disabled ?? null })),
        emptyPatLen: emptyPatRes.length,
        passThroughCount: passThrough.length,
        passThroughDisabled: passThrough[0]?.disabled ?? null,
        missingBaseThrew,
        loggerWarnHasAbsent: loggerWarns.join('\n').includes('absent-target'),
      })
    } finally {
      process.stderr.write = origStderr
      void ctx.fiber.dispose()
    }
    casePass(c)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

runCase1()
runCase2()
runCase3()
runCase4()
rawStdoutLog('ALL_SPEC_PASS|4')
