import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import Group from '@deepseek-ai/cordis-plugin-group'
import Schema from '@deepseek-ai/schemastery'
import {
  getDshRuntimeVersion,
  initProfile,
  loadProfile,
  mountRootInclude,
  readProfilePatches,
  resolveProfileDir,
  type ProfileContext,
} from './rc/packages/boot/app-boot/src/index.ts'
import { ConfigEditor } from './rc/packages/boot/config-editor/src/index.ts'
import SettingsForms, { SettingsConflictError } from './rc/packages/settings/settings/src/index.ts'
import {
  isVolatilePath,
  plainConfig,
  projectForm,
  volatileForm,
} from './rc/packages/settings/settings/src/schema.ts'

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

async function flushAsync(turns = 6): Promise<void> {
  for (let i = 0; i < turns; i++) {
    await new Promise<void>((r) => setTimeout(r, 0))
  }
}

function makeProfileContext(profile: ReturnType<typeof loadProfile>, anchor: string, cwd: string, home: string): ProfileContext {
  return {
    name: profile.name,
    dir: profile.dir,
    patchPath: profile.patchPath,
    installAnchor: anchor,
    cwd,
    home,
    startedBundles: ['@test/bundle-demo'],
    overlays: [],
  }
}

async function setupHarness(tmp: string, options?: {
  profilePatches?: string
  homePatches?: string
  legacySettingsYaml?: string
  withSettings?: boolean
}) {
  mkdirSync(tmp, { recursive: true })
  const root = realpathSync(tmp)
  const homeDir = join(root, 'dsh-home')
  const appDir = join(root, 'app')
  const anchor = join(appDir, 'package.json')
  ensureFile(anchor, JSON.stringify({ name: 'test-app', version: '1.0.0' }))
  const runtimeVer = getDshRuntimeVersion()

  const bundleDir = join(appDir, 'node_modules', '@test', 'bundle-demo')
  mkdirSync(bundleDir, { recursive: true })
  mkdirSync(homeDir, { recursive: true })

  const DemoPlugin = {
    name: 'demo',
    Config: Schema.object({
      endpoint: Schema.string().default('https://default.example').volatile(),
      apiKey: Schema.string().role('secret').required(false).volatile(),
      limit: Schema.number().default(5).volatile(),
      ordinary: Schema.string().default('fixed'),
    }),
    inject: [] as string[],
    apply() {},
  }
  const TelPlugin = {
    name: 'telemetry',
    Config: Schema.object({
      enabled: Schema.boolean().default(false).volatile(),
      endpoint: Schema.string().required(false).volatile(),
    }),
    inject: [] as string[],
    apply() {},
  }

  ensureFile(
    join(bundleDir, 'package.json'),
    JSON.stringify({
      name: '@test/bundle-demo',
      version: '1.0.0',
      dsh: {
        compatibility: { runtime: `^${runtimeVer}` },
        bundle: { patch: ['patches/base.yml'] },
      },
    }),
  )
  ensureFile(
    join(bundleDir, 'patches', 'base.yml'),
    [
      `- insert:`,
      `    - id: demo`,
      `      name: cordis:demo`,
      `      config:`,
      `        endpoint: https://base.example`,
      `    - id: telemetry`,
      `      name: cordis:telemetry`,
      `      config:`,
      `        enabled: false`,
      '',
    ].join('\n'),
  )

  const profileDir = resolveProfileDir('dev', homeDir)
  initProfile(profileDir, ['@test/bundle-demo'])
  const rootCfgPath = join(profileDir, 'cordis.yml')
  ensureFile(rootCfgPath, '[]\n')
  if (options?.profilePatches !== undefined) {
    ensureFile(join(profileDir, 'cordis.patch.yml'), options.profilePatches)
  }
  if (options?.homePatches !== undefined) {
    ensureFile(join(homeDir, 'cordis.patch.yml'), options.homePatches)
  }
  if (options?.legacySettingsYaml !== undefined) {
    ensureFile(join(homeDir, 'settings.yaml'), options.legacySettingsYaml)
  }

  const profile = loadProfile('dsh', 'dev', anchor, homeDir)
  const pctx = makeProfileContext(profile, anchor, root, homeDir)
  const ctx = new Context()
  ctx.baseUrl = pathToFileURL(profileDir).href + '/'
  const updates: Array<[string, number]> = []
  ctx.on('settings/document-updated', (ns, rev) => {
    updates.push([String(ns), Number(rev)])
  })
  ctx.provide('profileContext', pctx)
  await ctx.plugin(Loader)
  ctx.loader.builtins.group = Group
  ctx.loader.builtins.demo = DemoPlugin
  ctx.loader.builtins.telemetry = TelPlugin
  const initialPatches = readProfilePatches('dsh', pctx)
  await mountRootInclude(ctx, rootCfgPath, initialPatches, pathToFileURL(rootCfgPath).href, 'dsh')
  await ctx.loader.await()
  ctx.plugin(ConfigEditor)
  await flushAsync(4)
  if (options?.withSettings) {
    ctx.plugin(SettingsForms)
    await flushAsync(8)
  }
  return { root, ctx, profile, bundleDir, profileDir, homeDir, updates }
}

async function runCase1(): Promise<void> {
  const c = 'case_1_v01_schema_forms_and_volatile_projection'
  const baseSchema = Schema.object({
    endpoint: Schema.string().default('https://api.example'),
    apiKey: Schema.string().role('secret'),
    tempToken: Schema.string().volatile(),
    nested: Schema.object({
      flag: Schema.boolean().default(false),
      secretSeed: Schema.string().role('secret').volatile(),
    }),
  })
  const volForm = volatileForm(baseSchema)!
  const projected = projectForm(volForm, {
    endpoint: 'https://user.example',
    apiKey: '********',
    tempToken: 'should-keep-vol',
    nested: { flag: true, secretSeed: 'keep-nested-vol' },
  })
  trace(c, 1, 'schema_volatile_and_project', {
    has_volatile_form: Boolean(volForm),
    vol_keys: volForm.dict ? Object.keys(volForm.dict) : [],
    projected,
    vol_temp: isVolatilePath(baseSchema, ['tempToken']),
    vol_endpoint: isVolatilePath(baseSchema, ['endpoint']),
    vol_nested_secret: isVolatilePath(baseSchema, ['nested', 'secretSeed']),
  })

  const unionSchema = Schema.object({
    mode: Schema.union(['fast', 'safe']).volatile(),
    tags: Schema.array(Schema.string()).volatile(),
    plainField: Schema.string(),
  })
  const plain = plainConfig({
    endpoint: 'https://live.example',
    expr: '${{ env.MY_KEY }}',
    arr: ['a', '${{ env.ITEM }}'],
  })
  const uVol = volatileForm(unionSchema)
  trace(c, 2, 'schema_edge_unions_arrays_and_expr', {
    plain,
    u_has_vol: Boolean(uVol),
    u_vol_mode: isVolatilePath(unionSchema, ['mode']),
    u_vol_tags: isVolatilePath(unionSchema, ['tags', '0']),
    u_vol_plain: isVolatilePath(unionSchema, ['plainField']),
  })
  casePass(c)
}

async function runCase2(): Promise<void> {
  const c = 'case_2_v02_config_editor_entries_configuration_and_edit'
  const tmp = mkdtempSync(join(tmpdir(), 'p42-c2-'))
  try {
    const h = await setupHarness(tmp, {
      profilePatches: [
        '# keep header comment',
        '- id: demo',
        '  config:',
        '    endpoint: https://profile.example',
        '',
      ].join('\n'),
    })
    const ce = h.ctx.configEditor
    const entriesBefore = ce.entries().map((e) => ({
      id: e.options.id,
      ep: (e.options.config as Record<string, unknown>)?.endpoint ?? null,
    }))
    const cfgBefore = ce.configuration().map((r) => ({
      id: r.entry.options.id,
      inherited_ep: r.inherited.endpoint ?? null,
      override_ep: r.override.endpoint ?? null,
    }))
    const demoEntry = ce.entries().find((e) => e.options.id === 'demo')!
    await ce.edit(demoEntry, (cur) => ({ ...(cur ?? {}), endpoint: 'https://edited.example', apiKey: 'sk-demo' }))
    await flushAsync(4)
    const patchAfterEdit = normStr(readFileSync(join(h.profileDir, 'cordis.patch.yml'), 'utf8'), h.root)
    trace(c, 1, 'entries_configuration_and_edit', {
      doc_path: normStr(ce.documentPath, h.root),
      entries_before: entriesBefore,
      cfg_before: cfgBefore,
      keeps_comment: patchAfterEdit.includes('# keep header comment'),
      has_edited_ep: patchAfterEdit.includes('https://edited.example'),
    })

    const demoAfter = ce.entries().find((e) => e.options.id === 'demo')!
    await ce.edit(demoAfter, (_cur, inherited) => inherited)
    await flushAsync(4)
    const patchAfterRevert = readFileSync(join(h.profileDir, 'cordis.patch.yml'), 'utf8')
    const cfgAfterRevert = ce.configuration().map((r) => ({
      id: r.entry.options.id,
      inherited_ep: r.inherited.endpoint ?? null,
      override_keys: Object.keys(r.override),
    }))
    trace(c, 2, 'revert_to_inherited_removes_override', {
      keeps_comment: patchAfterRevert.includes('# keep header comment'),
      has_edited_ep: patchAfterRevert.includes('https://edited.example'),
      cfg_after_revert: cfgAfterRevert,
    })
    await h.ctx.fiber.dispose()
    casePass(c)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

async function runCase3(): Promise<void> {
  const c = 'case_3_v03_editor_inheritance_overrides_and_rollback'
  const tmp = mkdtempSync(join(tmpdir(), 'p42-c3-'))
  try {
    const h = await setupHarness(tmp, {
      profilePatches: '- id: demo\n  config:\n    endpoint: https://profile-layer.example\n',
      homePatches: '- id: demo\n  config:\n    endpoint: https://home-layer.example\n',
    })
    const ce = h.ctx.configEditor
    const beforeOverrideYaml = readFileSync(join(h.profileDir, 'cordis.patch.yml'), 'utf8')
    let overriddenMsg = ''
    const demoEntry = ce.entries().find((e) => e.options.id === 'demo')!
    try {
      await ce.edit(demoEntry, (cur) => ({ ...(cur ?? {}), endpoint: 'https://fail.example' }))
    } catch (err) {
      overriddenMsg = err instanceof Error ? err.message : String(err)
    }
    const afterOverrideYaml = readFileSync(join(h.profileDir, 'cordis.patch.yml'), 'utf8')
    trace(c, 1, 'home_override_refuses_edit', {
      overridden_msg: overriddenMsg,
      profile_unchanged: beforeOverrideYaml === afterOverrideYaml,
    })

    let abortMsg = ''
    let schemaRejected = false
    const telEntry = ce.entries().find((e) => e.options.id === 'telemetry')!
    try {
      await ce.edit(telEntry, () => {
        throw new Error('abort edit test')
      })
    } catch (err) {
      abortMsg = err instanceof Error ? err.message : String(err)
    }
    try {
      await ce.edit(telEntry, () => ({ enabled: 'not-a-boolean' }))
    } catch {
      schemaRejected = true
    }
    const afterErrorsYaml = readFileSync(join(h.profileDir, 'cordis.patch.yml'), 'utf8')
    trace(c, 2, 'callback_abort_and_schema_rollback', {
      abort_msg: abortMsg,
      schema_rejected: schemaRejected,
      profile_unchanged: beforeOverrideYaml === afterErrorsYaml,
    })
    await h.ctx.fiber.dispose()
    casePass(c)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

async function runCase4(): Promise<void> {
  const c = 'case_4_v04_settings_forms_layers_conflict_and_import'
  const tmp = mkdtempSync(join(tmpdir(), 'p42-c4-'))
  try {
    const h = await setupHarness(tmp, {
      withSettings: true,
      legacySettingsYaml: 'telemetry:\n  enabled: true\n  endpoint: https://tel.example\n',
    })
    const sf = h.ctx.settings
    await sf.prepareDocument()
    const demoEntry = h.ctx.configEditor.entries().find((e) => e.options.id === 'demo')!
    const disposePres = sf.configure({ auto: false }, demoEntry.fiber)
    const desc1 = sf.describe({ redactSecrets: true })
    const demo1 = desc1.find((d) => d.ns === 'demo')!
    await sf.update('demo', { endpoint: 'https://updated.example', apiKey: 'sk-secret-value' }, demo1.revision)
    await flushAsync(4)
    const desc2 = sf.describe({ redactSecrets: true })
    const demo2 = desc2.find((d) => d.ns === 'demo')!

    let conflictCode = ''
    try {
      await sf.update('demo', { endpoint: 'https://stale.example' }, demo1.revision)
    } catch (err) {
      if (err instanceof SettingsConflictError) {
        conflictCode = err.code
      }
    }

    let nonVolRejected = false
    try {
      await sf.update('demo', { ordinary: 'nope' }, demo2.revision)
    } catch {
      nonVolRejected = true
    }

    await sf.mutate('demo', [{ op: 'set', path: ['limit'], value: 42 }], demo2.revision)
    await flushAsync(4)
    const desc3 = sf.describe({ redactSecrets: true })
    const demo3 = desc3.find((d) => d.ns === 'demo')!
    disposePres()
    const descAfterDispose = sf.describe({ redactSecrets: true })
    const demoAfterDispose = descAfterDispose.find((d) => d.ns === 'demo')!

    trace(c, 1, 'configure_describe_update_mutate_conflict', {
      auto_gen_set_false: demo1.autoGenerate,
      auto_gen_restored: demoAfterDispose.autoGenerate,
      has_ordinary_field: 'ordinary' in demo1.value,
      rev1: demo1.revision,
      rev2: demo2.revision,
      rev3: demo3.revision,
      redacted_value: demo2.value,
      secrets_2: demo2.secrets,
      conflict_code: conflictCode,
      non_vol_rejected: nonVolRejected,
      limit_after_mutate: demo3.value.limit,
    })

    const tel4 = descAfterDispose.find((d) => d.ns === 'telemetry')!
    trace(c, 2, 'legacy_settings_yaml_import_and_event', {
      imported_exists: existsSync(join(h.homeDir, 'settings.yaml.imported')),
      raw_exists: existsSync(join(h.homeDir, 'settings.yaml')),
      tel_enabled: tel4.value.enabled,
      tel_endpoint: tel4.value.endpoint,
      has_update_events: h.updates.length > 0,
    })
    await h.ctx.fiber.dispose()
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

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
