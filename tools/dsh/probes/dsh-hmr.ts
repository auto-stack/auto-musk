import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Context, Service } from '@deepseek-ai/cordis'
import Timer from '@deepseek-ai/cordis-plugin-timer'
import { boot } from '@deepseek-ai/dsh-app-boot'
import Hmr from './rc/packages/boot/hmr/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function makeFakeInternal(loadCache: Map<string, unknown>) {
  return {
    version: 'v2' as const,
    loadCache,
    resolveSync: (baseUrl: string, spec: { specifier: string }) => ({ url: new URL(spec.specifier, baseUrl).href }),
    resolve: async (spec: string, baseUrl: string) => ({ url: new URL(spec, baseUrl).href }),
  }
}

async function case1(): Promise<void> {
  const id = 'case_1_v01_config_and_exclusive_queue'
  const cfg = Hmr.Config({})
  let missingInternalErr = false
  const ctxNoInt = new Context()
  Object.assign(ctxNoInt, { loader: { internal: undefined }, baseUrl: pathToFileURL(tmpdir() + '/').href })
  try {
    new Hmr(ctxNoInt, cfg)
  } catch (err) {
    missingInternalErr = err instanceof Error && err.message.includes('--expose-internals is required for HMR service')
  }
  await ctxNoInt.fiber.dispose()
  emit(id, 1, 'config_and_ctor_guard', {
    root_len: cfg.root.length,
    root_first: cfg.root[0],
    debounce: cfg.debounce,
    ignored_len: cfg.ignored.length,
    missing_internal_err: missingInternalErr,
  })

  const root = realpathSync(mkdtempSync(join(tmpdir(), 'dsh110-c1-')))
  const ctx = new Context()
  const loadCache = new Map<string, unknown>()
  const fakeLoader = {
    internal: makeFakeInternal(loadCache),
    entries: () => [],
    unwrapExports: (m: unknown) => m,
    import: async (u: string) => ({}),
    await: async () => {},
    exit: () => {},
  }
  Object.assign(ctx, { loader: fakeLoader, baseUrl: pathToFileURL(root + '/').href })
  const hmr = new Hmr(ctx, Hmr.Config({ root: [] }))
  const order: string[] = []
  let nestedErr = false
  const p1 = hmr.runExclusive(async () => {
    order.push('a')
    try {
      await hmr.runExclusive(async () => { order.push('nested') })
    } catch (err) {
      nestedErr = err instanceof Error && err.message.includes('HMR transactions cannot be nested')
    }
    throw new Error('boom')
  }).catch(() => 'caught')
  const p2 = hmr.runExclusive(async () => {
    order.push('b')
    return 42
  })
  const [r1, r2] = await Promise.all([p1, p2])
  const initGen = (hmr as unknown as { [Service.init](): AsyncGenerator<() => Promise<void>, void, unknown> })[Service.init]()
  const teardown = (await initGen.next()).value
  if (typeof teardown === 'function') await teardown()
  await ctx.fiber.dispose()
  let disposedErr = false
  try {
    await hmr.runExclusive(async () => 1)
  } catch (err) {
    disposedErr = err instanceof Error && err.message.includes('HMR is disposed')
  }
  rmSync(root, { recursive: true, force: true })
  emit(id, 2, 'exclusive_queue_and_guards', {
    order_ok: order.join(',') === 'a,b',
    nested_err: nestedErr,
    recovered_r1: r1 === 'caught',
    second_result: r2,
    disposed_err: disposedErr,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_watch_config_and_change_dispatch'
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'dsh110-c2-')))
  const ctx = new Context()
  const events: string[] = []
  ctx.on('hmr/change', (url) => { events.push(url) })
  const loadCache = new Map<string, unknown>()
  const fakeLoader = {
    internal: makeFakeInternal(loadCache),
    entries: () => [],
    unwrapExports: (m: unknown) => m,
    import: async () => ({}),
    await: async () => {},
    exit: () => {},
  }
  Object.assign(ctx, { loader: fakeLoader, baseUrl: pathToFileURL(root + '/').href })
  ctx.plugin(Timer)
  const hmr = new Hmr(ctx, Hmr.Config({ root: [root], debounce: 10 }))
  const cfgFile = join(root, 'patch.yml')
  const d1 = await hmr.watchConfig(cfgFile, async () => {})
  let dupErr = false
  try {
    await hmr.watchConfig(cfgFile, async () => {})
  } catch (err) {
    dupErr = err instanceof Error && err.message.includes('config path already registered')
  }
  await d1()
  const d2 = await hmr.watchConfig(cfgFile, async () => {})
  emit(id, 1, 'watch_config_dedup_and_reregister', {
    dup_rejected: dupErr,
    reregister_is_fn: typeof d2 === 'function',
  })

  await d2()
  await ctx.fiber.dispose()
  const otherFile = join(root, 'note.txt')
  writeFileSync(otherFile, 'hello\n')
  const ctx2 = new Context()
  const chgEvents: string[] = []
  ctx2.on('hmr/change', (url) => { chgEvents.push(url) })
  const fInternal = makeFakeInternal(new Map())
  const fakeLoader2 = {
    internal: fInternal,
    entries: () => [],
    unwrapExports: (m: unknown) => m,
    import: async () => ({}),
    await: async () => {},
    exit: () => {},
  }
  Object.assign(ctx2, { baseUrl: pathToFileURL(root + '/').href })
  ctx2.provide('loader', fakeLoader2 as never)
  const tWrap = ctx2.plugin(Timer)
  await tWrap.await()
  const hWrap = ctx2.plugin(Hmr, Hmr.Config({ root: [root], ignored: [], debounce: 10 }))
  await hWrap.await()
  const hmr2 = ctx2.get('hmr')
  let emittedChange = false
  if (hmr2 !== undefined) {
    const watcher = Reflect.get(hmr2, 'watcher') as { emit(ev: string, p: string): void } | undefined
    if (watcher !== undefined) {
      watcher.emit('change', otherFile)
      const deadline = Date.now() + 2000
      while (Date.now() < deadline && chgEvents.length === 0) {
        await new Promise((r) => setTimeout(r, 20))
      }
      emittedChange = chgEvents.some((u) => u.endsWith('/note.txt'))
    }
  }
  await ctx2.fiber.dispose()
  rmSync(root, { recursive: true, force: true })
  emit(id, 2, 'change_event_emitted', {
    emitted_hmr_change: emittedChange,
    change_event_count: chgEvents.length,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_partial_reload_and_rollback'
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'dsh110-c3-')))
  const modFile = join(root, 'plugin.mjs')
  const modUrl = pathToFileURL(modFile).href
  writeFileSync(modFile, 'export const name = "p"; export function apply() {}\n')

  const ctx = new Context()
  const warns: unknown[] = []
  ctx.logger.warn = ((m: unknown) => { warns.push(m) }) as typeof ctx.logger.warn
  const reloads: unknown[] = []
  ctx.on('hmr/reload', (m) => { reloads.push(m) })

  let gen = 1
  const ns1 = { name: 'p', version: 1, apply: () => {} }
  const ns2 = { name: 'p', version: 2, apply: () => {} }
  const entry = {
    options: { name: modUrl, config: {} },
    parent: { tree: { ctx: { baseUrl: pathToFileURL(root + '/').href } } },
    moduleNamespace: ns1,
    fiber: undefined as unknown,
  }
  const job1 = { url: modUrl, linked: [], module: { getNamespace: () => ns1, getStatus: () => 4 } }
  const loadCache = new Map<string, unknown>([[modUrl, job1]])
  const fakeLoader = {
    internal: makeFakeInternal(loadCache),
    entries: () => [entry],
    unwrapExports: (m: unknown) => m,
    import: async (u: string) => {
      if (gen === 2) {
        const job2 = { url: u, linked: [], module: { getNamespace: () => ns2, getStatus: () => 4 } }
        loadCache.set(u, job2)
        return ns2
      }
      throw { errors: [{ text: 'syntax boom' }] }
    },
    await: async () => {},
    exit: () => {},
  }
  Object.assign(ctx, { loader: fakeLoader, baseUrl: pathToFileURL(root + '/').href })
  const wrapper = ctx.registry.plugin(ns1 as never, {})
  const fiber1 = wrapper.ctx.fiber
  fiber1.entry = entry as never
  entry.fiber = wrapper

  const hmr = new Hmr(ctx, Hmr.Config({ root: [] }))
  Reflect.set(hmr, 'externals', new Set<string>())
  Reflect.set(hmr, 'stashed', new Set<string>([modUrl]))
  gen = 2
  const partial = Reflect.get(hmr, 'partialReload') as () => Promise<void>
  await partial.call(hmr)
  const reloadedOk = entry.moduleNamespace === ns2 && reloads.length === 1
  const entryFiberReplaced = entry.fiber !== wrapper
  const newRuntimeRegistered = ctx.registry.get(ns2 as never) !== undefined
  emit(id, 1, 'partial_reload_success', {
    entry_ns_updated: entry.moduleNamespace === ns2,
    reload_event_count: reloads.length,
    cache_has_mod: loadCache.has(modUrl),
    entry_fiber_replaced: entryFiberReplaced,
    new_runtime_registered: newRuntimeRegistered,
    reloaded_ok: reloadedOk,
  })

  gen = 3
  const cachedBeforeFail = loadCache.get(modUrl)
  Reflect.set(hmr, 'stashed', new Set<string>([modUrl]))
  let importFailed = false
  try {
    await partial.call(hmr)
  } catch (_e) {
    importFailed = true
  }
  const cacheRestored = loadCache.get(modUrl) === cachedBeforeFail
  const prevRuntimeIntact = ctx.registry.get(ns2 as never) !== undefined
  const warnedErr = warns.some((w) => w === 'syntax boom' || (typeof w === 'string' && w.includes('syntax boom')))
  await ctx.fiber.dispose()
  rmSync(root, { recursive: true, force: true })
  emit(id, 2, 'partial_reload_failure_rollback', {
    import_failed: importFailed,
    cache_restored: cacheRestored,
    prev_runtime_intact: prevRuntimeIntact,
    warned_error: warnedErr,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_profile_reconciliation_and_pending'
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'dsh110-c4-')))
  const ctx = new Context()
  const fakeLoader = {
    internal: makeFakeInternal(new Map()),
    entries: () => [],
    unwrapExports: (m: unknown) => m,
    import: async () => ({}),
    await: async () => {},
    exit: () => {},
  }
  Object.assign(ctx, { loader: fakeLoader, baseUrl: pathToFileURL(root + '/').href })
  const hmr = new Hmr(ctx, Hmr.Config({ root: [] }))
  let needExcl = false
  try {
    await hmr.reconcileProfile()
  } catch (err) {
    needExcl = err instanceof Error && err.message.includes('HMR profile reconciliation must run inside runExclusive')
  }
  let needProfile = false
  try {
    await hmr.runExclusive(() => hmr.reconcileProfile())
  } catch (err) {
    needProfile = err instanceof Error && err.message.includes('HMR profile reconciliation requires profileContext')
  }
  emit(id, 1, 'reconcile_guards', {
    must_run_exclusive_err: needExcl,
    requires_profile_context_err: needProfile,
  })

  const profDir = join(root, 'profile')
  const homeDir = join(root, 'home')
  mkdirSync(profDir, { recursive: true })
  mkdirSync(homeDir, { recursive: true })
  writeFileSync(join(profDir, 'package.json'), JSON.stringify({ name: 'test-prof', type: 'module', dsh: { profile: { bundles: [] } } }))
  writeFileSync(join(profDir, 'cordis.yml'), '[]\n')
  const modFile = join(profDir, 'mod.mjs')
  writeFileSync(modFile, 'export const a = 1\n')
  const modUrl = pathToFileURL(modFile).href
  const modJob = { url: modUrl, linked: [], module: { getNamespace: () => ({ a: 1 }), getStatus: () => 4 } }
  const loadCache = new Map<string, unknown>([[modUrl, { module: modJob }]])
  Reflect.set(loadCache, 'get', (u: string) => (Map.prototype.get.call(loadCache, u) as { module?: unknown } | undefined)?.module)
  const ctx2 = await boot('dsh', join(profDir, 'cordis.yml'), [])
  Object.assign(ctx2.loader, { internal: makeFakeInternal(loadCache) })
  ctx2.provide('profileContext', {
    name: 'test-prof',
    dir: profDir,
    patchPath: join(profDir, 'cordis.patch.yml'),
    installAnchor: join(profDir, 'package.json'),
    cwd: profDir,
    home: homeDir,
    startedBundles: [],
    overlays: [],
    telemetryDisabledEnv: undefined,
  } as never)
  ctx2.provide('appReady', { onReady: (cb: () => void) => { cb(); return () => {} } } as never)
  const hmr2 = new Hmr(ctx2, Hmr.Config({ root: [] }))
  Reflect.set(hmr2, 'hostModules', async () => new Set([modUrl]))
  const rec = await hmr2.runExclusive(() => hmr2.reconcileProfile())
  await ctx2.fiber.dispose()
  await ctx.fiber.dispose()
  rmSync(root, { recursive: true, force: true })
  emit(id, 2, 'reconcile_pending_host_module', {
    has_warnings_arr: Array.isArray(rec.warnings),
    pending_count: rec.pending.length,
    pending_reason: rec.pending[0]?.reason ?? '',
  })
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
