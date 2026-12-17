import { Context, Inject, Service } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { Entry } from './rc/vendor/loader/src/config/entry.ts'
import { EntryGroup, Group } from './rc/vendor/loader/src/config/group.ts'
import isolate, { GlobalRealm, LocalRealm } from './rc/vendor/loader/src/config/isolate.ts'
import { type EntryChange, EntryTree } from './rc/vendor/loader/src/config/tree.ts'

function trace(c: string, step: number, op: string, payload: Record<string, unknown>) {
  console.log(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string) {
  console.log(`CASE_PASS|${c}`)
}

class MemoryTree extends EntryTree {
  builtins: Record<string, any> = Object.create(null)
  commits: Array<{ id: string; has_from: boolean; opt_n: unknown; leg_n: unknown; has_opt: boolean; has_leg: boolean }> = []

  constructor(ctx: Context) {
    super(ctx)
    ;(ctx.root as any).loader = this
    ctx.on('internal/plugin', (fiber: any) => {
      if (fiber.parent?.[Entry.key] && !fiber.entry) {
        fiber.entry = fiber.parent[Entry.key]
        Inject.resolve(fiber.entry.options.inject, fiber.inject)
      }
    })
  }

  unwrapExports(ns: any) {
    return ns
  }

  showLog() {}

  commit(change: EntryChange): void {
    this.commits.push({
      id: change.id,
      has_from: Boolean(change.from),
      opt_n: change.options?.config?.n ?? null,
      leg_n: change.legacy?.config?.n ?? null,
      has_opt: Boolean(change.options),
      has_leg: Boolean(change.legacy),
    })
  }
}

async function runCase1() {
  const c = 'case_1_v01_entry_options_sort_disabled_and_group_crud'

  const ctx = new Context() as any
  const tree = new MemoryTree(ctx)
  tree.builtins.leaf = (_owner: Context, cfg: any) => {
    void cfg
  }
  tree.builtins.group = Group

  await tree.create({
    config: { a: 1 },
    zebra: 1,
    alpha: 2,
    name: 'cordis:leaf',
    id: 's1',
    beta: 3,
  } as any)
  const sortedKeys = Object.keys(tree.resolve('s1').options)
  tree.remove('s1')

  await tree.create({ id: 'grp', name: 'cordis:group', group: true, disabled: true, config: [] })
  const grpEntry = tree.resolve('grp')
  await grpEntry.fiber!.await()
  const subTree = new MemoryTree(grpEntry.fiber!.ctx)
  subTree.builtins = tree.builtins
  await subTree.create({ id: 'c1', name: 'cordis:leaf', disabled: false })
  const childEntry = subTree.resolve('c1')
  const childId = childEntry.id

  ctx.flag = false
  const disGroupSelf = grpEntry.disabled
  await grpEntry.update({ disabled: false })
  const childEnabledAfterParentFalse = !childEntry.disabled
  await grpEntry.update({ disabled: { __jsExpr: 'flag' } as any })
  const childEnabledWithJsExprFalse = !childEntry.disabled
  await grpEntry.update({ disabled: true })
  const childDisabledByParent = childEntry.disabled

  trace(c, 1, 'sort_keys_id_and_disabled', {
    sorted_keys: sortedKeys,
    child_id: childId,
    dis_group_self: disGroupSelf,
    child_enabled_after_parent_false: childEnabledAfterParentFalse,
    child_enabled_with_jsexpr_false: childEnabledWithJsExprFalse,
    child_disabled_by_parent: childDisabledByParent,
  })

  const partialDisposes: Array<{ id: string; active: boolean }> = []
  ctx.on('loader/partial-dispose', (entry: Entry, _legacy: any, active: boolean) => {
    partialDisposes.push({ id: entry.options.id, active })
  })

  let seenVal = 0
  let stopped = 0
  tree.builtins.leafVal = (owner: Context, cfg: { val?: number }) => {
    seenVal = cfg?.val ?? 0
    owner.effect(() => () => {
      stopped += 1
    })
  }

  const grp = tree.root
  await grp.update([
    { id: 'a1', name: 'cordis:leafVal', config: { val: 11 } },
    { id: 'a2', name: 'cordis:leafVal', config: { val: 22 } },
  ])
  const countAfterTwo = Object.keys(tree.store).length
  await grp.update([{ id: 'a2', name: 'cordis:leafVal', config: { val: 22 } }])
  const countAfterOne = Object.keys(tree.store).length

  await tree.create({
    id: 'nest',
    name: 'cordis:group',
    group: true,
    config: [{ id: 'g1', name: 'cordis:leafVal', config: { val: 7 } }],
  })
  const nestEntry = tree.resolve('nest')
  await nestEntry.fiber?.await()
  const nestHasSubgroup = Boolean(nestEntry.subgroup)
  const nestChildMountedVal = seenVal
  const stoppedBeforeRemove = stopped
  tree.remove('nest')
  await new Promise(r => setTimeout(r, 0))

  trace(c, 2, 'entry_group_create_update_remove_stop', {
    count_after_two: countAfterTwo,
    count_after_one: countAfterOne,
    partial_disposes_first: partialDisposes.map(p => `${p.id}:${p.active}`),
    nest_has_subgroup: nestHasSubgroup,
    nest_child_mounted_val: nestChildMountedVal,
    stopped_after_nest_remove: stopped > stoppedBeforeRemove,
  })

  await ctx.fiber.dispose()
  casePass(c)
}

async function runCase2() {
  const c = 'case_2_v02_tree_resolve_move_collision_and_commit_log'

  const ctx = new Context() as any
  const tree = new MemoryTree(ctx)
  tree.builtins.leaf = () => {}
  tree.builtins.group = Group

  const autoId = await tree.create({ name: 'cordis:leaf' })
  const autoOptId = tree.resolve(autoId).options.id
  let resolveErr = ''
  try {
    tree.resolve('missing')
  } catch (e: any) {
    resolveErr = String(e.message)
  }
  let resolveGroupErr = ''
  try {
    tree.resolveGroup(autoId)
  } catch (e: any) {
    resolveGroupErr = String(e.message)
  }

  let releaseSlow!: () => void
  let slowSettled = false
  tree.builtins.slow = () => new Promise<void>(resolve => {
    releaseSlow = resolve
  }).then(() => { slowSettled = true })
  tree.builtins.badPlugin = {}

  await tree.create({ id: 'slow', name: 'cordis:slow' })
  const createResolvedWhilePending = !slowSettled
  const tasksWhilePending = tree.getTasks().length
  releaseSlow()
  await tree.await()
  const tasksAfterAwait = tree.getTasks().length
  tree.remove('slow')

  let initRejectPropagated = false
  try {
    await tree.create({ id: 'badp', name: 'cordis:badPlugin' })
  } catch {
    initRejectPropagated = true
  }
  tree.remove('badp')

  trace(c, 1, 'tree_ensure_id_resolve_and_errors', {
    auto_id_len: autoId.length,
    auto_id_matches_opt: autoId === autoOptId,
    entries_count: [...tree.entries()].length,
    resolve_err: resolveErr,
    resolve_group_err: resolveGroupErr.replace(autoId, '<autoId>'),
    create_resolved_while_pending: createResolvedWhilePending,
    tasks_while_pending: tasksWhilePending,
    tasks_after_await: tasksAfterAwait,
    init_reject_propagated: initRejectPropagated,
  })

  const treeB = new MemoryTree(new Context() as any)
  treeB.builtins = tree.builtins

  await tree.create({ id: 'g1', name: 'cordis:group', group: true, config: [] })
  await tree.resolve('g1').fiber?.await()
  await tree.create({ id: 'g2', name: 'cordis:group', group: true, config: [] })
  await tree.resolve('g2').fiber?.await()
  await tree.create({ id: 'e1', name: 'cordis:leaf', config: { n: 1 } }, 'g1')
  tree.commits.length = 0

  // Intra-tree move g1 -> g2
  await tree.update('e1', { config: { n: 2 } }, 'g2', 0)
  const intraCommitCount = tree.commits.length
  const intraCommit = { ...tree.commits[0] }

  // Prepare cross-tree collision & move via a bridge group in tree
  await tree.create({ id: 'bridge', name: 'cordis:leaf', group: true })
  const bridge = tree.resolve('bridge')
  bridge.subgroup = treeB.root

  await treeB.create({ id: 'e1', name: 'cordis:leaf', config: { n: 9 } })
  let collisionErr = ''
  try {
    await tree.update('g2', {}, 'bridge')
  } catch (e: any) {
    collisionErr = String(e.message)
  }

  treeB.remove('e1')
  tree.commits.length = 0
  treeB.commits.length = 0
  await tree.update('g2', {}, 'bridge')
  const moveAHasE1 = Boolean(tree.store.e1)
  const moveBHasE1 = Boolean(treeB.store.e1)
  const moveBSubgroupTreeIsB = treeB.store.g2?.subgroup?.tree === treeB

  trace(c, 2, 'tree_move_intra_and_cross_with_collision', {
    intra_commit_count: intraCommitCount,
    intra_commit: intraCommit,
    collision_err: collisionErr,
    cross_src_commits: tree.commits,
    cross_dst_commits: treeB.commits,
    move_a_has_e1: moveAHasE1,
    move_b_has_e1: moveBHasE1,
    move_b_subgroup_tree_is_b: moveBSubgroupTreeIsB,
  })

  await ctx.fiber.dispose()
  await treeB.ctx.fiber.dispose()
  casePass(c)
}

async function runCase3() {
  const c = 'case_3_v03_volatile_hot_commit_fallback_and_listener_isolation'

  const ctx = new Context() as any
  const tree = new MemoryTree(ctx)
  const schema1 = z.object({
    title: z.string().volatile(),
    count: z.number().volatile().default(0),
    fixed: z.string().default('base'),
  })

  let mounts = 0
  const events: Array<{ receiver_ok: boolean; paths: readonly (readonly string[])[] }> = []
  let activeConfig: any
  tree.builtins.vol = {
    Config: schema1,
    apply(owner: Context, cfg: any) {
      mounts += 1
      activeConfig = cfg
      owner.on('loader/volatile-update', function (this: Context, paths: any) {
        events.push({ receiver_ok: this.fiber === owner.fiber, paths })
      })
    },
  }

  const id = await tree.create({ id: 'v1', name: 'cordis:vol', config: { title: 't0', count: 1, fixed: 'base' } })
  const entry = tree.resolve(id)
  const fib = entry.fiber!
  await fib.await()

  await entry.update({ config: { title: 't1', count: 2, fixed: 'base' } })
  const mountsAfterHot = mounts
  const eventsCountHot = events.length
  const hotTitle = activeConfig.title.get()
  const hotCount = activeConfig.count.get()
  const rawTitle = (fib.rawConfig as any).title

  await entry.update({ config: { title: 't1', count: 2, fixed: 'base' } })
  const eventsCountNoop = events.length

  trace(c, 1, 'volatile_hot_commit_events_and_noop', {
    mounts_after_hot: mountsAfterHot,
    events_count_hot: eventsCountHot,
    events_hot_0: events[0],
    hot_title: hotTitle,
    hot_count: hotCount,
    raw_title: rawTitle,
    events_count_noop: eventsCountNoop,
  })

  const schema2 = z.object({
    title: z.string().volatile(),
    count: z.number().min(0).volatile(),
    fixed: z.string(),
  })
  let mounts2 = 0
  let boomCalls = 0
  let okCalls = 0
  let latest2: any
  tree.builtins.vol2 = {
    Config: schema2,
    apply(owner: Context, cfg: any) {
      mounts2 += 1
      latest2 = cfg
      owner.on('loader/volatile-update', () => {
        boomCalls += 1
        throw new Error('listener fail')
      })
      owner.on('loader/volatile-update', () => {
        okCalls += 1
      })
    },
  }

  const id2 = await tree.create({ id: 'v2', name: 'cordis:vol2', config: { title: 'a', count: 1, fixed: 'same' } })
  const entry2 = tree.resolve(id2)
  await entry2.fiber!.await()

  // Suppress expected warning log noise
  const origWarn = ctx.logger.warn
  let warnCount = 0
  ctx.logger = Object.assign(ctx.logger, {})
  const unexp = ctx.events.on('internal/warning', () => { warnCount += 1 })
  void origWarn
  void unexp

  await entry2.update({ config: { title: 'bad', count: -5, fixed: 'same' } })
  const mountsAfterInvalid = mounts2
  const titleAfterInvalid = latest2.title.get()

  await entry2.update({ config: { title: 'good', count: 4, fixed: 'same' } })
  const mountsAfterBoom = mounts2
  const titleAfterBoom = latest2.title.get()

  await entry2.update({ config: { title: 'remount', count: 5, fixed: 'diff' } })
  await entry2.fiber!.await()
  const mountsAfterOrdinary = mounts2
  const fixedAfterOrdinary = latest2.fixed

  trace(c, 2, 'volatile_invalid_ordinary_remount_and_listener_isolation', {
    mounts_after_invalid: mountsAfterInvalid,
    title_after_invalid: titleAfterInvalid,
    mounts_after_boom: mountsAfterBoom,
    boom_calls: boomCalls,
    ok_calls: okCalls,
    title_after_boom: titleAfterBoom,
    mounts_after_ordinary: mountsAfterOrdinary,
    fixed_after_ordinary: fixedAfterOrdinary,
  })

  await ctx.fiber.dispose()
  casePass(c)
}

async function runCase4() {
  const c = 'case_4_v04_isolate_realms_service_migration_intercept_and_gc'

  const ctx = new Context() as any
  const tree = new MemoryTree(ctx)
  await ctx.plugin(isolate).await()

  const lr = new LocalRealm({ options: { id: 'loc1' } } as any)
  const gr = new GlobalRealm('grp1')

  const provLog: string[] = []
  const consLog: Array<{ tag: unknown; itag: unknown }> = []
  tree.builtins.prov = (owner: Context) => {
    provLog.push('prov')
    owner.reflect.provide('svc', { tag: 'v1' })
  }
  tree.builtins.cons = {
    inject: ['svc'],
    apply(owner: Context) {
      consLog.push({
        tag: (owner as any).svc?.tag ?? null,
        itag: (owner[Context.intercept] as any)?.svc?.mode ?? null,
      })
    },
  }

  await tree.create({ id: 'p1', name: 'cordis:prov' })
  await tree.resolve('p1').fiber!.await()
  await tree.create({ id: 'c1', name: 'cordis:cons' })
  await tree.resolve('c1').fiber!.await()
  await tree.create({ id: 'c2', name: 'cordis:cons' })
  await tree.resolve('c2').fiber!.await()

  const p1 = tree.resolve('p1')
  const c1 = tree.resolve('c1')
  const c2 = tree.resolve('c2')
  await p1.update({ isolate: { svc: 'shared' } })
  const c2SeenBeforeC1Iso = ((c2.ctx as any).svc?.tag) ?? null
  await c1.update({ isolate: { svc: 'shared' }, intercept: { svc: { mode: 'x' } } })
  await c1.fiber!.await()
  const c1Sym = c1.ctx[Context.isolate].svc
  const c1SeenInShared = ((c1.ctx as any).svc?.tag) ?? null
  const c1InterceptMode = ((c1.ctx[Context.intercept] as any)?.svc?.mode) ?? null

  trace(c, 1, 'realms_and_isolate_patch_context_migration', {
    lr_suffix: lr.suffix,
    gr_suffix: gr.suffix,
    gr_size_before_del: (gr.access('svc', true), gr.size),
    gr_size_after_del: (gr.delete('svc'), gr.size),
    c2_seen_before_c1_iso: c2SeenBeforeC1Iso,
    c1_seen_in_shared: c1SeenInShared,
    c1_intercept_mode: c1InterceptMode,
    store_migrated_ok: Boolean(ctx.reflect.store[c1Sym]),
  })

  // Hold second ref in c2, remove p1 -> c1's shared symbol unchanged; then remove c1 -> c2 removes -> new ref gets new symbol
  await c2.update({ isolate: { svc: 'shared' } })
  const symC2WhileShared = c2.ctx[Context.isolate].svc
  tree.remove('p1')
  await c1.update({ isolate: null })
  const symC2StillSame = c2.ctx[Context.isolate].svc === symC2WhileShared
  tree.remove('c2')

  await tree.create({ id: 'p2', name: 'cordis:prov', isolate: { svc: 'shared' } })
  await tree.resolve('p2').fiber!.await()
  const symP2AfterGc = tree.resolve('p2').ctx[Context.isolate].svc

  trace(c, 2, 'partial_dispose_global_realm_gc', {
    sym_c2_still_same_before_gc: symC2StillSame,
    sym_p2_fresh_after_gc: symP2AfterGc !== symC2WhileShared,
    p2_store_alive: Boolean(ctx.reflect.store[symP2AfterGc]),
  })

  await ctx.fiber.dispose()
  casePass(c)
}

async function main() {
  await runCase1()
  await runCase2()
  await runCase3()
  await runCase4()
  console.log('ALL_SPEC_PASS|4')
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
