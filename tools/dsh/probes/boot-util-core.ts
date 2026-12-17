import assert from 'node:assert/strict'
import { Context } from '@deepseek-ai/cordis'
import { brandNumber, brandString, type Branded, type BrandedNumber } from '@deepseek-ai/dsh-brand'
import {
  createLaunchEnvironmentSnapshot,
  DSH_LAUNCH_ENVIRONMENT_KEY,
  launchedThroughSsh,
  launchEnvironmentOf,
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
} from '@deepseek-ai/dsh-official-bundles'
import type {
  DshBundleManifest,
  DshClientManifest,
  DshPackageManifest,
  PluginLocalizedMeta,
} from '@deepseek-ai/dsh-package-manifest'

const rawStdoutLog = console.log.bind(console)

function trace(c: string, step: number, op: string, payload: Record<string, unknown>): void {
  rawStdoutLog(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string): void {
  rawStdoutLog(`CASE_PASS|${c}`)
}

function runCase1(): void {
  const c = 'case_1_v01_official_bundles_templates_and_sets'

  assert.deepEqual(PROFILE_TEMPLATES.headless.bundles, ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-headless'])
  assert.deepEqual(PROFILE_TEMPLATES['sdk-minimal'].bundles, ['@deepseek-ai/dsh-sdk-minimal'])
  assert.deepEqual(DEFAULT_PROFILE_BUNDLES, ['@deepseek-ai/dsh-base'])

  trace(c, 1, 'official_bundles_templates_and_lists', {
    template_keys: Object.keys(PROFILE_TEMPLATES),
    acp_bundles: [...PROFILE_TEMPLATES.acp.bundles],
    sdk_minimal_bundles: [...PROFILE_TEMPLATES['sdk-minimal'].bundles],
    headless_tuple: [...INSTALLATION_OWNED_PROFILE_TUPLES.headless],
    retired: [...RETIRED_BUNDLES],
    default_bundles: [...DEFAULT_PROFILE_BUNDLES],
    optional_count: OPTIONAL_BUNDLES.length,
    optional_first_last: [OPTIONAL_BUNDLES[0], OPTIONAL_BUNDLES[OPTIONAL_BUNDLES.length - 1]],
    on_demand: [...ON_DEMAND_BUNDLES],
  })

  trace(c, 2, 'plugin_manager_sets_and_ordering', {
    protected_count: PROTECTED_PLUGINS.size,
    protected_has_loader: PROTECTED_PLUGINS.has('@deepseek-ai/cordis-plugin-loader'),
    protected_has_cua: PROTECTED_PLUGINS.has('@deepseek-ai/dsh-cua-bundle'),
    hidden_bundles: [...HIDDEN_BUNDLES],
    extension_bundles: [...EXTENSION_BUNDLES],
    more_count: MORE_BUNDLES.length,
    more_tail: MORE_BUNDLES[MORE_BUNDLES.length - 1],
    experimental_count: EXPERIMENTAL_BUNDLES.size,
    experimental_has_worktree: EXPERIMENTAL_BUNDLES.has('@deepseek-ai/dsh-experimental-tool-worktree'),
    experimental_has_codex: EXPERIMENTAL_BUNDLES.has('@deepseek-ai/dsh-subagent-codex'),
  })

  casePass(c)
}

function runCase2(): void {
  const c = 'case_2_v02_on_demand_catalog_and_package_manifest'

  const claude = OFFICIAL_ON_DEMAND_CATALOG[0]
  const codex = OFFICIAL_ON_DEMAND_CATALOG[1]
  const allSvgIcons = OFFICIAL_ON_DEMAND_CATALOG.every(e => e.meta.icon.startsWith('data:image/svg+xml;base64,'))
  const allNoVersion = OFFICIAL_ON_DEMAND_CATALOG.every(e => !Object.prototype.hasOwnProperty.call(e, 'version'))
  const matchesOnDemand = JSON.stringify(OFFICIAL_ON_DEMAND_CATALOG.map(e => e.packageName)) === JSON.stringify(ON_DEMAND_BUNDLES)
  assert.equal(allSvgIcons, true)
  assert.equal(allNoVersion, true)
  assert.equal(matchesOnDemand, true)

  const title0 = typeof claude.meta.title === 'string' ? claude.meta.title : claude.meta.title.zh
  const desc1 = typeof codex.meta.description === 'string' ? codex.meta.description : codex.meta.description.en
  const titleLocaleCount = typeof claude.meta.title === 'string' ? 1 : Object.keys(claude.meta.title).length
  const descLocaleCount = typeof codex.meta.description === 'string' ? 1 : Object.keys(codex.meta.description).length

  trace(c, 1, 'official_on_demand_catalog_metadata', {
    catalog_len: OFFICIAL_ON_DEMAND_CATALOG.length,
    pkg_names: OFFICIAL_ON_DEMAND_CATALOG.map(e => e.packageName),
    matches_on_demand: matchesOnDemand,
    claude_zh_title: title0,
    codex_en_desc: desc1,
    all_svg_icons: allSvgIcons,
    all_no_version: allNoVersion,
    locale_keys_count: [titleLocaleCount, descLocaleCount],
  })

  const bundle: DshBundleManifest = {
    platforms: ['win32', 'linux'],
    patch: ['./a.yml', './b.yml'],
    listedByDefault: false,
  }
  const client: DshClientManifest = {
    platform: 'web',
    inject: ['logger'],
    immediately: true,
    external: ['sample/client'],
  }
  const manifest: DshPackageManifest = {
    name: 'sample-bundle',
    version: '1.2.3',
    dsh: {
      manifestVersion: 1,
      bundle,
      client,
    },
  }
  const meta: PluginLocalizedMeta = {
    title: { en: 'Hello', zh: '你好' },
    error: 'non-fatal warning',
  }
  const titleMap = meta.title as Record<string, string>
  const jaFallbackEn = titleMap.ja ?? titleMap.en

  trace(c, 2, 'package_manifest_structures', {
    manifest_name: manifest.name,
    manifest_version: manifest.version,
    bundle_platforms: manifest.dsh?.bundle?.platforms ?? [],
    bundle_patch: manifest.dsh?.bundle?.patch ?? '',
    bundle_listed: manifest.dsh?.bundle?.listedByDefault,
    client_platform: manifest.dsh?.client?.platform,
    client_immediately: manifest.dsh?.client?.immediately,
    localized_ja_fallback_en: jaFallbackEn,
    meta_error: meta.error,
  })

  casePass(c)
}

function runCase3(): void {
  const c = 'case_3_v03_brand_string_and_number_identity'

  type Sid = Branded<'SessionId'>
  type Ord = BrandedNumber<'EventOrdinal'>

  const sPlain: Sid = brandString<Sid>('sess-123')
  const sEmpty: Sid = brandString<Sid>('')
  const sUnicode: Sid = brandString<Sid>('会话-αβγ')
  assert.equal(sPlain, 'sess-123')
  assert.equal(sEmpty, '')

  trace(c, 1, 'brand_string_runtime_values', {
    s_plain: sPlain,
    s_empty: sEmpty,
    s_unicode: sUnicode,
  })

  const nInt: Ord = brandNumber<Ord>(7)
  const nFloat: Ord = brandNumber<Ord>(3.5)
  const nNeg: Ord = brandNumber<Ord>(-42)
  const nNan: Ord = brandNumber<Ord>(Number.NaN)
  assert.equal(nInt, 7)
  assert.equal(Number.isNaN(nNan), true)

  trace(c, 2, 'brand_number_runtime_values', {
    n_int: nInt,
    n_float: nFloat,
    n_neg: nNeg,
    n_is_nan: Number.isNaN(nNan),
  })

  casePass(c)
}

function runCase4(): void {
  const c = 'case_4_v04_launch_environment_layers_ssh_and_context'

  const layered = createLaunchEnvironmentSnapshot([
    { source: 'process', values: { SHARED: 'from-process', ONLY_PROCESS: 'p', EMPTY: '', CASEKEY: 'upper' } },
    { source: 'project-env', path: '/work/.env', values: { SHARED: 'from-project', ONLY_PROJECT: 'j' } },
    { source: 'user-env', path: '/home/.dsh/.env', values: { SHARED: 'from-user', ONLY_USER: 'u' } },
  ])
  const shared = layered.get('SHARED')
  const onlyProject = layered.get('ONLY_PROJECT')
  const onlyUser = layered.get('ONLY_USER')
  const emptyVal = layered.get('EMPTY')
  const reversed = createLaunchEnvironmentSnapshot([
    { source: 'user-env', path: '/u', values: { K: 'u' } },
    { source: 'process', values: { K: 'p' } },
  ])

  const mutable: Record<string, string> = { KEY: 'first' }
  const snapMut = createLaunchEnvironmentSnapshot([{ source: 'process', values: mutable }])
  mutable.KEY = 'second'
  mutable.LATE = 'added'

  trace(c, 1, 'layered_snapshot_precedence_and_immutability', {
    shared_val: shared?.value,
    shared_source: shared?.source,
    shared_has_path: shared !== undefined && Object.prototype.hasOwnProperty.call(shared, 'path'),
    only_project: onlyProject,
    only_user: onlyUser,
    absent_is_undef: layered.get('ABSENT') === undefined,
    filtered_excluded_undef: layered.getFrom('ONLY_PROJECT', ['process', 'user-env']) === undefined,
    filtered_canonical: layered.getFrom('SHARED', ['user-env', 'process']),
    empty_sources_undef: layered.getFrom('SHARED', []) === undefined,
    empty_val: emptyVal,
    reversed_k: reversed.get('K'),
    after_mutate_key: snapMut.get('KEY')?.value,
    after_mutate_late_undef: snapMut.get('LATE') === undefined,
    case_key_val: layered.get('casekey')?.value,
  })

  const sshProcConn = launchedThroughSsh(createLaunchEnvironmentSnapshot([{ source: 'process', values: { SSH_CONNECTION: '1.2.3.4 22 5.6.7.8 22' } }]))
  const sshProcTty = launchedThroughSsh(createLaunchEnvironmentSnapshot([{ source: 'process', values: { SSH_TTY: '/dev/pts/0' } }]))
  const sshProjOnly = launchedThroughSsh(createLaunchEnvironmentSnapshot([{ source: 'project-env', values: { SSH_CONNECTION: 'stale' } }]))
  const sshUserOnly = launchedThroughSsh(createLaunchEnvironmentSnapshot([{ source: 'user-env', values: { SSH_TTY: '/dev/pts/9' } }]))
  const sshEmpty = launchedThroughSsh(createLaunchEnvironmentSnapshot([{ source: 'process', values: { SSH_CONNECTION: '', SSH_TTY: '' } }]))

  const ctxWith = new Context()
  ctxWith.provide(DSH_LAUNCH_ENVIRONMENT_KEY, layered)
  const resolvedWith = launchEnvironmentOf(ctxWith)
  const sameRef = resolvedWith === layered

  const prevEnv = process.env.DSH_ENV_SPEC_FALLBACK
  process.env.DSH_ENV_SPEC_FALLBACK = 'ambient'
  let fallbackEntry: unknown
  try {
    const emptyCtx = new Context()
    fallbackEntry = launchEnvironmentOf(emptyCtx).get('DSH_ENV_SPEC_FALLBACK')
  } finally {
    if (prevEnv === undefined) delete process.env.DSH_ENV_SPEC_FALLBACK
    else process.env.DSH_ENV_SPEC_FALLBACK = prevEnv
  }

  trace(c, 2, 'ssh_detection_and_context_fallback', {
    ssh_proc_conn: sshProcConn,
    ssh_proc_tty: sshProcTty,
    ssh_proj_only: sshProjOnly,
    ssh_user_only: sshUserOnly,
    ssh_empty: sshEmpty,
    ctx_provided_same_ref: sameRef,
    ctx_fallback_entry: fallbackEntry,
  })

  casePass(c)
}

function main(): void {
  runCase1()
  runCase2()
  runCase3()
  runCase4()
  rawStdoutLog('ALL_SPEC_PASS|4')
}

main()
