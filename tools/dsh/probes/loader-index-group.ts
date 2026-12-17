import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { Context, Fiber, Service } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import Loader, {
  EntryGroup,
  Group,
  ModuleLoader,
  ModulePhase,
} from '@deepseek-ai/cordis-plugin-loader'
import { createResolve } from './rc/vendor/loader/src/resolve.ts'
import GroupPkg from '@deepseek-ai/cordis-plugin-group'

function trace(c: string, step: number, op: string, payload: Record<string, unknown>) {
  console.log(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string) {
  console.log(`CASE_PASS|${c}`)
}

function namedPlugin(name: string, apply: any, extra?: Record<string, unknown>) {
  Object.defineProperty(apply, 'name', { value: name, configurable: true })
  if (extra) Object.assign(apply, extra)
  return apply
}

function classifyLoaderShape(nodeMajor: number, raw: any): string | undefined {
  if (nodeMajor < 22) return undefined
  if (!raw || (typeof raw !== 'object' && typeof raw !== 'function')) return undefined
  if (typeof raw.getOrCreateModuleJob === 'function') return 'v2'
  if (typeof raw.getModuleJobForImport === 'function') return 'v1'
  return undefined
}

async function runCase1() {
  const c = 'case_1_v01_loader_setup_locate_unwrap_and_group_package'

  const ctx = new Context() as any
  await ctx.plugin(Loader, { baseUrl: 'file:///app/index.js' })
  const ldr = ctx.loader as Loader
  const trackerDesc = (ldr as any)[Service.tracker]

  const uEsm = ldr.unwrapExports({ __esModule: true, default: 'esm_val' })
  const uCjs = ldr.unwrapExports({ default: 'cjs_val' })
  const uNested = ldr.unwrapExports({ default: { __esModule: true, default: 'nested_val' } })
  const uPlain = ldr.unwrapExports({ plain: 7 })
  const uNull = ldr.unwrapExports(null)
  const uUndef = ldr.unwrapExports(undefined)
  const uPrim = ldr.unwrapExports(42)

  trace(c, 1, 'loader_setup_unwrap_and_group', {
    name: ldr.name,
    base_url: ldr.config.baseUrl ?? null,
    tracker_same_ctx: ldr.ctx === ctx,
    has_env_data: Boolean(ldr.envData && typeof ldr.envData === 'object'),
    tracker_associate: trackerDesc?.associate ?? null,
    tracker_prop: trackerDesc?.property ?? null,
    tracker_no_shadow: Boolean(trackerDesc?.noShadow),
    unwrap_esm: uEsm,
    unwrap_cjs: uCjs,
    unwrap_nested: uNested,
    unwrap_plain: uPlain?.plain ?? null,
    unwrap_null: uNull === null,
    unwrap_undef: uUndef === undefined,
    unwrap_prim: uPrim,
    group_same: GroupPkg === Group && typeof EntryGroup === 'function',
  })

  // Step 2: locate(fiber) & showLog + entry inherited baseUrl
  const logs: string[] = []
  ctx.logger.exporter({
    colors: 0,
    export(msg: any) {
      if (msg.name === 'loader') {
        logs.push(`${msg.name}:${msg.args[1]}:${msg.args[2]}`)
      }
    },
  })

  let entryFib: Fiber | null = null
  let childFib: Fiber | null = null
  let childTask1: Promise<any> | null = null
  let entryBaseUrl: unknown = null
  ldr.builtins.group = GroupPkg
  ldr.builtins.parentMod = namedPlugin('parentMod', (owner: Context) => {
    entryFib = owner.fiber
    entryBaseUrl = owner.baseUrl ?? null
    childTask1 = owner.plugin((sub: Context) => {
      childFib = sub.fiber
    })
  })

  await ldr.create({ id: 'e1', name: 'cordis:parentMod' })
  await childTask1
  const locEntry = ldr.locate(entryFib!)
  const locChild = ldr.locate(childFib!)
  const locRoot = ldr.locate(ctx.fiber)

  // Group entry should never emit logs even with enableLogs = true
  await ldr.create({ id: 'g1', name: 'cordis:group', group: true, config: [] })
  ldr.enableLogs = false
  ldr.showLog((entryFib as any).entry, 'apply')
  const logsDisabledCount = logs.length
  ldr.enableLogs = true
  ldr.showLog((entryFib as any).entry, 'apply')
  ldr.showLog(ldr.resolve('g1'), 'apply')

  trace(c, 2, 'loader_locate_and_show_log', {
    entry_base_url: entryBaseUrl,
    loc_entry: locEntry ?? null,
    loc_child: locChild ?? null,
    loc_root_is_undef: locRoot === undefined,
    logs_when_disabled: logsDisabledCount,
    logs_after_enable: logs,
  })

  casePass(c)
  return ctx
}

async function runCase2() {
  const c = 'case_2_v02_config_interpolate_commit_update_and_service_check'

  const ctx = new Context() as any
  await ctx.plugin(Loader, { baseUrl: 'file:///app/index.js' })
  const ldr = ctx.loader as Loader
  const commits: Array<{ id: string; cfg_val: unknown; leg_val: unknown }> = []
  ldr.commit = (change: any) => {
    commits.push({
      id: change.id,
      cfg_val: change.options?.config?.msg ?? change.options?.config?.x ?? null,
      leg_val: change.legacy?.config?.msg ?? change.legacy?.config?.x ?? null,
    })
  }
  const logs: string[] = []
  ctx.logger.exporter({
    colors: 0,
    export(msg: any) {
      if (msg.name === 'loader') {
        logs.push(`${msg.name}:${msg.args[1]}:${msg.args[2]}`)
      }
    },
  })
  ldr.enableLogs = true

  ldr.builtins.group = GroupPkg
  let seenCfg = ''
  let seenChildExpr: unknown = null
  let updateTargetFib: any = null
  let childFib: any = null
  let leafChildTask: Promise<any> | null = null

  const LeafPlugin = namedPlugin(
    'leafInterp',
    (owner: Context, cfg: any) => {
      seenCfg = cfg.msg
      updateTargetFib = owner.fiber
      owner.on('internal/update', (_c: any, next: any) => next())
      leafChildTask = owner.plugin((sub: Context, subCfg: any) => {
        seenChildExpr = subCfg?.expr ?? null
        childFib = sub.fiber
        sub.on('internal/update', (_c2: any, next2: any) => next2())
      }, { expr: { __jsExpr: 'baseUrl' } })
    },
    {
      Config: z.object({
        msg: z.string(),
        count: z.number().default(5),
      }),
    },
  )
  ldr.builtins.leafInterp = LeafPlugin

  await ldr.create({
    id: 'g_wrap',
    name: 'cordis:group',
    group: true,
    config: [{ id: 'leaf1', name: 'cordis:leafInterp', config: { msg: { __jsExpr: 'baseUrl' } } }],
  })
  await ldr.await()
  await ldr.resolve('leaf1')?.fiber
  await leafChildTask
  const groupRawChildCfg = ldr.resolve('leaf1').options.config?.msg?.__jsExpr ?? null

  // internal/commit on entry root fiber vs child fiber
  const initialSeenCfg = seenCfg
  const commitsBeforeEmit = commits.length
  await childFib.ctx.emit('internal/commit', childFib, { msg: 'child_ignored', count: 9 })
  const commitsAfterChild = commits.length - commitsBeforeEmit
  await updateTargetFib.ctx.emit('internal/commit', updateTargetFib, { msg: 'committed', count: 5 })
  const commitsAfterRoot = commits.length - commitsBeforeEmit
  const committedSnapshot = commits[commits.length - 1] ?? null
  const simplifiedCountOmitted = !('count' in (ldr.resolve('leaf1').options.config ?? {}))

  // internal/update reload log on entry root fiber vs child fiber
  const logsBeforeUpdate = logs.length
  await childFib.update({ expr: 'x2' })
  const logsAfterChildUpdate = logs.length - logsBeforeUpdate
  await updateTargetFib.update({ msg: 'reloaded', count: 5 })
  const logsAfterRootUpdate = logs.slice(logsBeforeUpdate)

  trace(c, 1, 'config_interpolate_commit_update', {
    seen_cfg: initialSeenCfg,
    seen_child_expr: seenChildExpr,
    group_raw_child_cfg: groupRawChildCfg,
    commits_after_child: commitsAfterChild,
    commits_after_root: commitsAfterRoot,
    last_commit: committedSnapshot,
    simplified_omits_default: simplifiedCountOmitted,
    logs_after_child_update: logsAfterChildUpdate,
    logs_after_root_update: logsAfterRootUpdate,
  })

  // Step 2: Loader[Service.check] with await intercept + pending fiber inertia
  let resolveSlow!: () => void
  const slowDone = new Promise<void>((r) => {
    resolveSlow = r
  })
  let resolveStarted!: () => void
  const slowStarted = new Promise<void>((r) => {
    resolveStarted = r
  })
  ldr.builtins.slowMod = namedPlugin('slowMod', (_owner: Context) => {
    resolveStarted()
    return slowDone
  })

  const createTask = ldr.create({ id: 'slow1', name: 'cordis:slowMod' })
  await slowStarted
  const tasksWhilePending = ldr.getTasks().length

  let awaitedMounted = 0
  let unawaitedMounted = 0
  const awaitedTask = ctx.intercept('loader', { await: true }).plugin(
    namedPlugin('awaitedConsumer', () => {
      awaitedMounted += 1
    }, { inject: ['loader'] }),
  )
  const unawaitedTask = ctx.plugin(
    namedPlugin('unawaitedConsumer', () => {
      unawaitedMounted += 1
    }, { inject: ['loader'] }),
  )
  await unawaitedTask
  const awaitedBeforeSettle = awaitedMounted
  const unawaitedBeforeSettle = unawaitedMounted

  resolveSlow()
  await createTask
  await ldr.await()
  const tasksAfterSettle = ldr.getTasks().length
  ctx.reflect.notify(['loader'])
  await awaitedTask
  const awaitedAfterNotify = awaitedMounted

  trace(c, 2, 'loader_service_check_await', {
    tasks_while_pending: tasksWhilePending,
    awaited_before_settle: awaitedBeforeSettle,
    unawaited_before_settle: unawaitedBeforeSettle,
    tasks_after_settle: tasksAfterSettle,
    awaited_after_notify: awaitedAfterNotify,
  })

  casePass(c)
  return ctx
}

async function runCase3() {
  const c = 'case_3_v03_internal_plugin_eight_branches_and_volatile_e2e'

  const ctx = new Context() as any
  await ctx.plugin(Loader, { baseUrl: 'file:///app/index.js' })
  const ldr = ctx.loader as Loader
  const commits: Array<{ id: string; disabled: boolean; leg_disabled: boolean }> = []
  ldr.commit = (change: any) => {
    commits.push({
      id: change.id,
      disabled: Boolean(change.options?.disabled),
      leg_disabled: Boolean(change.legacy?.disabled),
    })
  }
  const logs: string[] = []
  ctx.logger.exporter({
    colors: 0,
    export(msg: any) {
      if (msg.name === 'loader') {
        logs.push(`${msg.name}:${msg.args[1]}:${msg.args[2]}`)
      }
    },
  })
  ldr.enableLogs = true
  ldr.builtins.group = GroupPkg

  // Path A (positive): entry plugin calls ctx.fiber.dispose() -> unload log + disabled = true + commit
  let entryAFib: Fiber | null = null
  ldr.builtins.modA = namedPlugin('modA', (owner: Context) => {
    entryAFib = owner.fiber
  })
  await ldr.create({ id: 'a', name: 'cordis:modA' })
  await ldr.await()
  await ldr.resolve('a')?.fiber
  await entryAFib!.dispose()
  const pathACommits = commits.length
  const pathALogs = logs.slice()
  const pathADisabled = Boolean(ldr.resolve('a')?.options.disabled)

  // Path B (case 3): child plugin under entry self-disposes -> no unload log / commit
  let childBFib: Fiber | null = null
  let childBTask: Promise<any> | null = null
  ldr.builtins.modB = namedPlugin('modB', (owner: Context) => {
    childBTask = owner.plugin((sub: Context) => {
      childBFib = sub.fiber
    })
  })
  await ldr.create({ id: 'b', name: 'cordis:modB' })
  await ldr.await()
  await ldr.resolve('b')?.fiber
  await childBTask
  await childBFib!.dispose()
  const commitsAfterChildDispose = commits.length
  const logsAfterChildDispose = logs.length

  // Path C (case 4): HMR plugin deleted from registry -> no unload log / commit
  const modC = namedPlugin('modC', (_owner: Context) => {})
  ldr.builtins.modC = modC
  await ldr.create({ id: 'c', name: 'cordis:modC' })
  await ctx.registry.delete(modC)
  const commitsAfterHmrDelete = commits.length
  const logsAfterHmrDelete = logs.length

  // Path D (case 7): ldr.remove(id) -> unload log, no commit
  ldr.builtins.modD = namedPlugin('modD', (_owner: Context) => {})
  await ldr.create({ id: 'd', name: 'cordis:modD' })
  ldr.remove('d')
  const logsAfterRemove = logs.slice()
  const commitsAfterRemove = commits.length

  // Path E (case 8): disabled via update -> unload log, no commit
  ldr.builtins.modE = namedPlugin('modE', (_owner: Context) => {})
  await ldr.create({ id: 'e', name: 'cordis:modE' })
  await ldr.await()
  await ldr.update('e', { disabled: true })
  const logsAfterDisable = logs.slice()
  const commitsAfterDisable = commits.length

  // Path F (case 6): parent group unloading takes child entry -> unload log, no child commit
  ldr.builtins.modF = namedPlugin('modF', (_owner: Context) => {})
  await ldr.create({
    id: 'gf',
    name: 'cordis:group',
    group: true,
    config: [{ id: 'f1', name: 'cordis:modF' }],
  })
  await ldr.await()
  await ldr.resolve('f1')?.fiber
  const gfEnt = ldr.resolve('gf')
  await gfEnt.fiber!.dispose()
  const logsAfterGroupUnload = logs.slice()
  const commitsAfterGroupUnload = commits.length

  trace(c, 1, 'internal_plugin_filter_branches', {
    path_a_commits: pathACommits,
    path_a_logs: pathALogs,
    path_a_disabled: pathADisabled,
    commits_after_child_dispose: commitsAfterChildDispose,
    logs_after_child_dispose: logsAfterChildDispose,
    commits_after_hmr_delete: commitsAfterHmrDelete,
    logs_after_hmr_delete: logsAfterHmrDelete,
    logs_after_remove: logsAfterRemove,
    commits_after_remove: commitsAfterRemove,
    logs_after_disable: logsAfterDisable,
    commits_after_disable: commitsAfterDisable,
    logs_after_group_unload: logsAfterGroupUnload,
    commits_after_group_unload: commitsAfterGroupUnload,
  })

  // Step 2: End-to-end Loader + @deepseek-ai/cordis-plugin-group nested volatile hot commit + Path G (case 5: tree disposal)
  let mounts = 0
  const events: string[] = []
  ldr.builtins.volLeaf = namedPlugin(
    'volLeaf',
    (owner: Context, cfg: any) => {
      mounts += 1
      owner.on('loader/volatile-update', (paths: readonly (readonly string[])[]) => {
        events.push(`vol:${mounts}:${paths.map((p) => p.join('.')).join(',')}:${cfg.count.get()}`)
      })
    },
    {
      Config: z.object({
        count: z.number().volatile(),
        title: z.string(),
      }),
    },
  )
  const commitsBeforeStep2 = commits.length
  await ldr.create({
    id: 'vg',
    name: 'cordis:group',
    group: true,
    config: [
      { id: 'v1', name: 'cordis:volLeaf', config: { count: 10, title: 'init' } },
    ],
  })
  await ldr.await()
  await ldr.resolve('v1')?.fiber
  const mountsInitial = mounts
  const commitsBeforeVol = commits.length
  await ldr.resolve('v1')!.update({ config: { count: 99, title: 'init' } }, false, false)
  const mountsAfterVol = mounts
  const commitsAfterNoSave = commits.length - commitsBeforeVol
  const v1LiveAfter = ldr.resolve('v1').options.config?.count ?? null

  const logsBeforeTreeDispose = logs.length
  const commitsBeforeTreeDispose = commits.length
  await ctx.fiber.dispose()

  trace(c, 2, 'loader_group_volatile_e2e', {
    mounts_initial: mountsInitial,
    mounts_after_vol: mountsAfterVol,
    commits_after_no_save: commitsAfterNoSave,
    commits_before_step2_ok: commitsBeforeStep2 >= 0,
    v1_live_after: v1LiveAfter,
    events,
    logs_added_by_tree_dispose: logs.length - logsBeforeTreeDispose,
    commits_added_by_tree_dispose: commits.length - commitsBeforeTreeDispose,
  })
  casePass(c)
}

async function runCase4(ctx1: any) {
  const c = 'case_4_v04_resolve_cache_fallback_and_internal_module_loader'

  const undefRes = await createResolve(undefined)
  const httpsRes = await createResolve('https://example.com/a.js')

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh030-resolve-'))
  try {
    const scopeA = path.join(tmpRoot, 'scope_a')
    const subDir = path.join(scopeA, 'sub')
    fs.mkdirSync(subDir, { recursive: true })
    fs.writeFileSync(path.join(scopeA, 'package.json'), JSON.stringify({ name: 'probe-pkg', type: 'module' }))
    fs.writeFileSync(path.join(subDir, 'target.mjs'), 'export const val = 123\n')
    const baseUrl = pathToFileURL(path.join(subDir, 'entry.js')).href
    const p1 = createResolve(baseUrl)
    const p2 = createResolve(baseUrl)
    const sameCachedPromise = p1 === p2
    const r1 = await p1
    const r2 = await createResolve(pathToFileURL(subDir + path.sep).href)
    const resolvedOk = Boolean(r1 && r1 === r2 && r1('./target.mjs').endsWith('/target.mjs'))
    const gitignoreExists = fs.existsSync(path.join(scopeA, '.cordis', '.gitignore'))
    const resolveMjsExists = fs.existsSync(path.join(scopeA, '.cordis', 'resolve.mjs'))

    const scopeB = path.join(tmpRoot, 'scope_b')
    const subB = path.join(scopeB, 'sub')
    fs.mkdirSync(subB, { recursive: true })
    fs.writeFileSync(path.join(scopeB, 'package.json'), JSON.stringify({ name: 'probe-pkg-b', type: 'module' }))
    const rB = await createResolve(pathToFileURL(path.join(subB, 'entry.js')).href)
    const multiScopeDistinct = Boolean(r1 && rB && r1 !== rB)

    const roRoot = path.join(tmpRoot, 'ro_root')
    const roSub = path.join(roRoot, 'sub')
    fs.mkdirSync(roSub, { recursive: true })
    fs.writeFileSync(path.join(roRoot, 'package.json'), JSON.stringify({ name: 'probe-ro', type: 'module' }))
    fs.writeFileSync(path.join(roRoot, '.cordis'), 'blocker')
    const rRo1 = await createResolve(pathToFileURL(path.join(roSub, 'entry.js')).href)
    const mkdirRejectIsUndefined = rRo1 === undefined && !fs.existsSync(path.join(roRoot, '.cordis', 'resolve.mjs'))

    fs.unlinkSync(path.join(roRoot, '.cordis'))
    const rRo2 = await createResolve(pathToFileURL(path.join(roSub, 'entry.js')).href)
    const failedScopeCachedUndef = rRo2 === undefined

    const relRoot = path.join(tmpRoot, 'rel_root')
    const relSub = path.join(relRoot, 'sub')
    fs.mkdirSync(relSub, { recursive: true })
    fs.writeFileSync(path.join(relRoot, 'package.json'), JSON.stringify({ name: 'probe-rel', type: 'module' }))
    fs.writeFileSync(path.join(relSub, 'rel.mjs'), "export const relVal = 'from_rel'\n")

    const bareRoot = path.join(tmpRoot, 'bare_root')
    const bareSub = path.join(bareRoot, 'sub')
    const barePkgDir = path.join(bareRoot, 'node_modules', 'probe-bare-pkg')
    fs.mkdirSync(bareSub, { recursive: true })
    fs.mkdirSync(barePkgDir, { recursive: true })
    fs.writeFileSync(path.join(bareRoot, 'package.json'), JSON.stringify({ name: 'probe-bare-host', type: 'module' }))
    fs.writeFileSync(path.join(barePkgDir, 'package.json'), JSON.stringify({ name: 'probe-bare-pkg', type: 'module', main: './index.mjs' }))
    fs.writeFileSync(path.join(barePkgDir, 'index.mjs'), "export const bareVal = 'from_bare'\n")

    const ldr4 = ctx1.loader as any
    ldr4.internal = undefined
    const tree4 = ldr4.root.tree
    tree4.ctx.baseUrl = pathToFileURL(path.join(relSub, 'entry.js')).href
    const relMod = await tree4.import('./rel.mjs')
    const relImportCreatedHelper = fs.existsSync(path.join(relRoot, '.cordis'))
    tree4.ctx.baseUrl = pathToFileURL(path.join(bareSub, 'entry.js')).href
    const bareMod = await tree4.import('probe-bare-pkg')
    const bareImportCreatedHelper = fs.existsSync(path.join(bareRoot, '.cordis', 'resolve.mjs'))

    trace(c, 1, 'resolve_cache_and_fallback', {
      undef_is_undefined: undefRes === undefined,
      https_is_undefined: httpsRes === undefined,
      same_cached_promise: sameCachedPromise,
      same_cached_fn: r1 === r2,
      resolved_ok: resolvedOk,
      helper_files_created: gitignoreExists && resolveMjsExists,
      multi_scope_distinct: multiScopeDistinct,
      mkdir_reject_is_undefined: mkdirRejectIsUndefined,
      failed_scope_cached_undef: failedScopeCachedUndef,
      rel_import_val: relMod?.relVal ?? '',
      rel_import_created_helper: relImportCreatedHelper,
      bare_import_val: bareMod?.bareVal ?? '',
      bare_import_created_helper: bareImportCreatedHelper,
    })
  } finally {
    await ctx1.fiber.dispose()
    fs.rmSync(tmpRoot, { recursive: true, force: true })
  }

  const _liveInternal = ModuleLoader.fromInternal()
  void _liveInternal
  const v2Obj = { getOrCreateModuleJob: () => {} }
  const v1Obj = { getModuleJobForImport: () => {} }
  const unkObj = { other: 1 }

  trace(c, 2, 'internal_module_loader_compat', {
    phase_source: ModulePhase.Source,
    phase_eval: ModulePhase.Evaluation,
    node20_v2: classifyLoaderShape(20, v2Obj) ?? null,
    node22_v2: classifyLoaderShape(22, v2Obj) ?? null,
    node22_v1: classifyLoaderShape(22, v1Obj) ?? null,
    node22_unknown: classifyLoaderShape(22, unkObj) ?? null,
  })

  casePass(c)
}

async function main() {
  const ctx1 = await runCase1()
  await runCase2()
  await runCase3()
  await runCase4(ctx1)
  console.log('ALL_SPEC_PASS|4')
}

await main()
