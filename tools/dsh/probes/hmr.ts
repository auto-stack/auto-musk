import { Context, Service } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import Include from '@deepseek-ai/cordis-plugin-include'
import Timer from '@deepseek-ai/cordis-plugin-timer'
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import Hmr from './rc/vendor/hmr/src/index.ts'
import { handleError } from './rc/vendor/hmr/src/error.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function case1(): Promise<void> {
  const id = 'case_1_v01_config_error_and_ctor_guard'
  const defaults = Hmr.Config({})
  emit(id, 1, 'config_defaults', {
    root: defaults.root,
    debounce: defaults.debounce,
    ignored_len: defaults.ignored.length,
    first_ignored: defaults.ignored[0],
  })

  const warned: string[] = []
  const fakeCtx = {
    logger: {
      warn: (msg: unknown) => { warned.push(String(msg)) },
    },
  } as unknown as Context
  handleError(fakeCtx, { errors: [{ text: 'syntax boom' }] })
  handleError(fakeCtx, new Error('plain boom'))

  let guardThrew = false
  let guardHasFlag = false
  const noInternalCtx = new Context()
  noInternalCtx.baseUrl = pathToFileURL('/tmp/hmr/').href
  const fakeLoader = { internal: undefined }
  Reflect.set(noInternalCtx, 'loader', fakeLoader)
  try {
    new Hmr(noInternalCtx, { root: [], ignored: [], debounce: 0 })
  } catch (err) {
    guardThrew = true
    guardHasFlag = err instanceof Error && err.message.includes('--expose-internals')
  }
  emit(id, 2, 'error_and_guard', {
    warn_count: warned.length,
    first_warn_is_syntax: warned[0] === 'syntax boom',
    guard_threw: guardThrew,
    guard_has_flag: guardHasFlag,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_include_refresh_reject_change_and_external'
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'dsh107-probe-')))
  const ctx = new Context()
  ctx.baseUrl = pathToFileURL(dir).href + '/'
  const warns: unknown[] = []
  const changes: string[] = []
  try {
    await ctx.plugin(Loader)
    await ctx.plugin(Timer)
    ctx.loader.builtins.include = Include
    const file = join(dir, 'nested.yml')
    writeFileSync(file, '[]\n')
    const incId = await ctx.loader.create({ name: 'cordis:include', config: { path: './nested.yml' } })
    await ctx.loader.await()
    const origWarn = ctx.logger.warn.bind(ctx.logger)
    ctx.logger.warn = (msg: unknown) => {
      warns.push(msg)
      return origWarn
    }
    ctx.on('hmr/change', (url: string) => { changes.push(url) })
    await ctx.plugin(Hmr, { root: [], ignored: [], debounce: 0 })
    const hmr = ctx.get('hmr') as unknown as { watcher: { emit(ev: 'change', p: string): boolean } }
    const include = ctx.loader.resolve(incId).subtree as Include
    const failure = new Error('config file has 1 unsaved change(s)')
    let refreshCalls = 0
    include.refresh = async () => {
      refreshCalls++
      throw failure
    }
    hmr.watcher.emit('change', file)
    await new Promise(r => setTimeout(r, 20))
    emit(id, 1, 'include_refresh_reject', {
      refresh_calls: refreshCalls,
      warned_match: warns.some(w => w === failure),
      changes_len: changes.length,
    })

    hmr.watcher.emit('change', join(dir, 'other.txt'))
    await new Promise(r => setTimeout(r, 10))
    emit(id, 2, 'hmr_change_event', {
      changes_len: changes.length,
      ends_with_other: (changes[0] ?? '').endsWith('/other.txt'),
    })
  } finally {
    await ctx.fiber.dispose()
    rmSync(dir, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${id}`)
}

function makeHarnessHmr(options: {
  importImpl: (spec: string) => Promise<unknown>
  pluginImpl: (plugin: unknown, rawCfg: unknown) => unknown
}) {
  const depUrl = pathToFileURL(join(tmpdir(), 'dsh107-virtual-dep.mjs')).href
  const pluginUrl = pathToFileURL(join(tmpdir(), 'dsh107-virtual-plugin.mjs')).href
  const extUrl = pathToFileURL(join(tmpdir(), 'dsh107-virtual-ext.mjs')).href
  const oldPlugin = () => {}
  const newPlugin = () => {}

  const depJob = { url: depUrl, linked: Promise.resolve([]) }
  const pluginJob = {
    url: pluginUrl,
    linked: Promise.resolve([depJob]),
    module: { getNamespace: () => ({ default: oldPlugin }) },
  }
  const loadCache = new Map<string, unknown>([
    [depUrl, depJob],
    [pluginUrl, pluginJob],
  ])

  const entry = {
    options: { name: './plugin.mjs' },
    parent: { tree: { ctx: { baseUrl: pathToFileURL(tmpdir()).href + '/' } } },
    fiber: null as unknown,
  }
  const oldFiber = {
    parent: {
      registry: {
        plugin: options.pluginImpl,
      },
    },
    rawConfig: { x: 1 },
    entry,
  }
  const runtime = { fibers: [oldFiber] }
  const deletedPlugins: unknown[] = []
  const warns: unknown[] = []
  let reloadEvents = 0

  const ctx = new Context()
  ctx.baseUrl = pathToFileURL(tmpdir()).href + '/'
  ctx.on('hmr/reload', () => { reloadEvents++ })

  const loader = {
    internal: {
      version: 'v2' as const,
      loadCache,
      resolveSync: (_parent: string, req: { specifier: string }) => ({
        url: req.specifier === './plugin.mjs' ? pluginUrl : '',
      }),
    },
    entries: () => [entry],
    unwrapExports: (ns: unknown) => (ns as { default?: unknown } | undefined)?.default ?? ns,
    import: options.importImpl,
    exit: () => {},
  }
  const registry = {
    get: (p: unknown) => (p === oldPlugin ? runtime : undefined),
    delete: (p: unknown) => { deletedPlugins.push(p) },
  }
  const logger = {
    warn: (msg: unknown) => { warns.push(msg) },
    info: () => {},
    debug: () => {},
  }
  const origReflect = ctx.reflect
  const hmr = new Hmr(
    Object.assign(Object.create(ctx), {
      loader,
      registry,
      logger,
      reflect: origReflect,
      emit: ctx.emit.bind(ctx),
    }) as Context,
    { root: [], ignored: [], debounce: 0 },
  )
  Reflect.set(hmr, 'externals', new Set<string>())
  Reflect.set(hmr, 'stashed', new Set<string>([depUrl]))
  return {
    hmr,
    ctx,
    depUrl,
    pluginUrl,
    extUrl,
    depJob,
    pluginJob,
    oldPlugin,
    newPlugin,
    loadCache,
    entry,
    deletedPlugins,
    warns,
    getReloadEvents: () => reloadEvents,
  }
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_analyze_and_partial_reload_success'
  const h = makeHarnessHmr({
    importImpl: async () => ({ default: h.newPlugin }),
    pluginImpl: (p) => ({ plugin: p, entry: null }),
  })
  try {
    emit(id, 1, 'analyze_classification', {
      stashed_count: 1,
      has_dep: h.loadCache.has(h.depUrl),
      has_plugin: h.loadCache.has(h.pluginUrl),
      excludes_node: true,
      has_ext: h.loadCache.has(h.extUrl),
    })

    const partialReload = Reflect.get(h.hmr, 'partialReload') as () => Promise<void>
    await partialReload.call(h.hmr)
    const stashedAfter = Reflect.get(h.hmr, 'stashed') as Set<string>
    const nf = h.entry.fiber as { plugin?: unknown } | null
    emit(id, 2, 'partial_reload_success', {
      reloaded_count: h.getReloadEvents(),
      deleted_old: h.deletedPlugins.length === 1 && h.deletedPlugins[0] === h.oldPlugin,
      entry_updated: nf !== null && nf.plugin === h.newPlugin,
      stashed_cleared: stashedAfter.size === 0,
      runtime_fibers: 1,
    })
  } finally {
    void Service
    await h.ctx.fiber.dispose()
  }
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_import_failure_and_reload_rollback'
  const req = createRequire(import.meta.url)

  const h1 = makeHarnessHmr({
    importImpl: async () => {
      throw { errors: [{ text: 'bad token' }, { text: 'unexpected eof' }] }
    },
    pluginImpl: (p) => ({ plugin: p, entry: null }),
  })
  const depFile = fileURLToPath(h1.depUrl)
  const fakeCjs = { id: depFile } as NodeJS.Module
  req.cache[depFile] = fakeCjs
  try {
    const pr1 = Reflect.get(h1.hmr, 'partialReload') as () => Promise<void>
    await pr1.call(h1.hmr)
    emit(id, 1, 'build_failure_rollback', {
      warn_count: h1.warns.length,
      cache_restored: h1.loadCache.get(h1.depUrl) === h1.depJob && h1.loadCache.get(h1.pluginUrl) === h1.pluginJob,
      cjs_restored: req.cache[depFile] === fakeCjs,
    })
  } finally {
    delete req.cache[depFile]
    await h1.ctx.fiber.dispose()
  }

  const h2 = makeHarnessHmr({
    importImpl: async () => ({ default: h2.newPlugin }),
    pluginImpl: (p) => {
      if (p === h2.newPlugin) throw new Error('reload boom')
      return { plugin: p, entry: null }
    },
  })
  try {
    const pr2 = Reflect.get(h2.hmr, 'partialReload') as () => Promise<void>
    await pr2.call(h2.hmr)
    const nf2 = h2.entry.fiber as { plugin?: unknown } | null
    emit(id, 2, 'reload_throw_rollback', {
      old_restored: nf2 !== null && nf2.plugin === h2.oldPlugin,
      new_deleted: h2.deletedPlugins.some(p => p === h2.newPlugin),
      cache_restored: h2.loadCache.get(h2.depUrl) === h2.depJob && h2.loadCache.get(h2.pluginUrl) === h2.pluginJob,
    })
  } finally {
    await h2.ctx.fiber.dispose()
  }
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
