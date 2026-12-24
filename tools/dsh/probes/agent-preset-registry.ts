import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import Group from '@deepseek-ai/cordis-plugin-group'
import SessionStore, { SessionId } from '@deepseek-ai/dsh-session'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import AgentRegistry from '@deepseek-ai/dsh-agent'
import { createScope } from '@deepseek-ai/dsh-scope'
import AgentPresetRegistry, {
  auditRows,
  leakedServices,
} from './rc/packages/preset/agent-preset-registry/src/index.ts'
import { mountPreset, serviceForMount } from './rc/packages/preset/agent-preset-registry/src/mount.ts'
import { mountedCompositionRows } from './rc/packages/preset/agent-preset-registry/src/composition-inventory.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function setupHarness(defaultId: string, selectedDefault?: string): Promise<Context> {
  const ctx = new Context()
  await ctx.plugin(Loader)
  ctx.loader.builtins.group = Group
  ctx.loader.builtins.contrib = { apply() {} }
  ctx.loader.builtins.contribB = { apply() {} }
  await ctx.plugin(SessionStore)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(AgentRegistry)
  if (selectedDefault !== undefined) {
    await ctx.plugin(AgentPresetRegistry, { default: defaultId, selectedDefault })
  } else {
    await ctx.plugin(AgentPresetRegistry, { default: defaultId })
  }
  return ctx
}

function errInfo(err: unknown): { code: string | null; msg: string } {
  const e = err as { code?: unknown; message?: unknown }
  return {
    code: typeof e?.code === 'string' ? e.code : null,
    msg: typeof e?.message === 'string' ? e.message : String(err),
  }
}

async function case1(): Promise<void> {
  const id = 'case_1_v01_mount_audit_and_leaked_services'
  const ctx = new Context()
  await ctx.plugin(Loader)
  ctx.loader.builtins.group = Group

  let unscopedRejected = false
  let unscopedHasMsg = false
  try {
    await mountPreset(ctx, 'unscoped', [])
  } catch (err) {
    unscopedRejected = true
    unscopedHasMsg = errInfo(err).msg.includes('requires a scope')
  }

  let entryId = ''
  let rowEntryId: string | null = null
  let keptSubtree = false
  let keptSubgroup = false
  const scopes: ReturnType<typeof createScope>[] = []
  ctx.loader.builtins.parent = {
    inject: ['loader'],
    async apply(owner: Context) {
      const entry = owner.fiber.entry!
      const prevTree = entry.subtree
      const prevGroup = entry.subgroup
      const scope = createScope(owner, {})
      scopes.push(scope)
      const mount = await mountPreset(scope.ctx, 'owned', [{ id: 'child', name: 'missing', disabled: true }])
      entryId = [...mount.tree.entries()][0]!.id
      rowEntryId = mountedCompositionRows(mount.tree)[0]!.entryId
      keptSubtree = entry.subtree === prevTree
      keptSubgroup = entry.subgroup === prevGroup
      const row = mount.tree.root.data[0]!
      mount.tree.commit({ id: 'child', group: mount.tree.root, legacy: { ...row }, options: row })
    },
  }
  await ctx.loader.root.update([{ id: 'parent', name: 'cordis:parent' }])
  await ctx.loader.await()
  emit(id, 1, 'unscoped_and_owner_preserve', {
    unscoped_rejected: unscopedRejected,
    unscoped_has_msg: unscopedHasMsg,
    entry_id: entryId,
    row_entry_id: rowEntryId,
    kept_subtree: keptSubtree,
    kept_subgroup: keptSubgroup,
  })
  for (const s of scopes) await s.dispose()

  const ctx2 = new Context()
  await ctx2.plugin(Loader)
  ctx2.loader.builtins.stringFailure = () => { throw 'string rejection' }
  ctx2.loader.builtins.aggregateFailure = () => {
    throw new AggregateError([
      new Error('first member'),
      new Error('wrapped member', { cause: new AggregateError(['nested member'], 'nested aggregate') }),
    ], 'aggregate rejection')
  }
  ctx2.loader.builtins.waiting = { inject: ['unavailableForAudit'], apply() {} }
  await ctx2.loader.root.update([
    { id: 'missing', name: 'cordis:missingBuiltin' },
    { id: 'disabled', name: 'cordis:missingBuiltin', disabled: true },
    { id: 'string', name: 'cordis:stringFailure' },
    { id: 'aggregate', name: 'cordis:aggregateFailure' },
    { id: 'waiting', name: 'cordis:waiting' },
  ])
  const audit = await auditRows(ctx2.loader.root.tree)

  ctx2.loader.builtins.leaker = {
    apply(owner: Context) {
      owner.provide('leakedSvc' as never, 'bad' as never)
    },
  }
  ctx2.loader.builtins.isoProv = {
    apply(owner: Context) {
      owner.isolate('isoSvc' as never, Symbol('iso')).provide('isoSvc' as never, 'iso-val' as never)
    },
  }
  let leakRejected = false
  let leakHasMsg = false
  let isoLeaked: string[] = []
  let isoSvcVal: unknown = null
  const scopeCleanup: ReturnType<typeof createScope>[] = []
  await ctx2.plugin({
    inject: ['loader'],
    async apply(owner: Context) {
      const leakScope = createScope(owner, {})
      scopeCleanup.push(leakScope)
      try {
        await mountPreset(leakScope.ctx, 'leaky', [{ id: 'lk', name: 'cordis:leaker' }])
      } catch (err) {
        leakRejected = true
        leakHasMsg = errInfo(err).msg.includes('Preset services require isolate realms: leakedSvc')
      }
      const isoScope = createScope(owner, {})
      scopeCleanup.push(isoScope)
      const isoMount = await mountPreset(isoScope.ctx, 'iso', [{ id: 'ip', name: 'cordis:isoProv' }])
      isoLeaked = leakedServices(ctx2, isoMount.fiber)
      isoSvcVal = serviceForMount(ctx2, isoMount, 'isoSvc' as never)
    },
  })
  for (const s of scopeCleanup) await s.dispose()

  emit(id, 2, 'audit_and_leaked_services', {
    failed: audit.failed,
    pending: audit.pending,
    leak_rejected: leakRejected,
    leak_has_msg: leakHasMsg,
    iso_leaked: isoLeaked,
    iso_svc_value: isoSvcVal,
  })
  await ctx.fiber.dispose()
  await ctx2.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_register_roster_and_read_document'
  const ctxOv = await setupHarness('standard', 'override')
  const defaultOverrideId = ctxOv.agentPresets.defaultId
  await ctxOv.fiber.dispose()

  const ctx = await setupHarness('standard')
  const reg = ctx.agentPresets
  let emptyRejected = false
  let emptyHasMsg = false
  try {
    await reg.register({ id: '   ', plugins: [] })
  } catch (err) {
    emptyRejected = true
    emptyHasMsg = errInfo(err).msg === 'Preset id must not be empty'
  }

  await reg.register({ id: 'broken', plugins: [{ name: 'missing-preset-plugin-for-test' }] })
  await reg.register({ id: 'standard', name: 'Standard', description: 'General', order: 2, plugins: [{ id: 'c', name: 'cordis:contrib' }] })
  await reg.register({ id: 'empty', order: 1, plugins: [{ id: 'off', name: 'missing', disabled: true }] })

  let dupRejected = false
  let dupHasMsg = false
  try {
    await reg.register({ id: 'standard', plugins: [] })
  } catch (err) {
    dupRejected = true
    dupHasMsg = errInfo(err).msg === 'Duplicate agent preset: standard'
  }

  const listed = await reg.list()
  const resolvedDefault = await reg.resolve()
  const resolvedBroken = await reg.resolve('broken')
  const roster = await reg.remoteExportList()
  let absentCode: string | null = null
  try {
    await reg.resolve('absent')
  } catch (err) {
    absentCode = errInfo(err).code
  }
  emit(id, 1, 'default_id_and_register_validation', {
    default_override_id: defaultOverrideId,
    default_id: reg.defaultId,
    empty_rejected: emptyRejected,
    empty_has_msg: emptyHasMsg,
    dup_rejected: dupRejected,
    dup_has_msg: dupHasMsg,
    list_ids: listed.map(r => r.id),
    resolve_default: resolvedDefault,
    resolve_broken_has_flag: typeof resolvedBroken.broken === 'string' && resolvedBroken.broken.length > 0,
    roster_defaults: roster.presets.map(r => ({ id: r.id, isDefault: r.isDefault })),
    resolve_absent_code: absentCode,
  })

  await reg.register({
    id: 'doc_test',
    name: 'Doc',
    description: 'Desc',
    plugins: [
      { id: 'windows-only', name: 'missing', disabled: { __jsExpr: "process.platform !== 'win32'" } },
    ],
  })
  const doc = await reg.readDocument('doc_test')
  let readAbsentCode: string | null = null
  try {
    await reg.readDocument('absent')
  } catch (err) {
    readAbsentCode = errInfo(err).code
  }
  const inv = await reg.compositionInventory()
  const invSummary = inv.map(r => ({
    id: r.id,
    isDefault: r.isDefault,
    has_broken: typeof r.broken === 'string',
    rows: r.rows,
  }))
  emit(id, 2, 'read_document_and_inventory', {
    doc_preset: doc.agentPreset,
    doc_name: doc.name,
    doc_desc: doc.description,
    doc_has_js_expr_key: doc.content.includes('__jsExpr'),
    doc_has_js_tag: doc.content.includes("disabled: !!js process.platform !== 'win32'"),
    doc_starts_ok: doc.content.startsWith('- id: windows-only\n  name: missing\n'),
    read_absent_code: readAbsentCode,
    inv_summary: invSummary,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_retain_rebind_compose_from_and_acquire_scope'
  const ctx = await setupHarness('standard')
  const reg = ctx.agentPresets

  const unreg1 = await reg.register({ id: 'standard', plugins: [{ id: 'c1', name: 'cordis:contrib' }] })
  const scope1 = createScope(ctx, {})
  const m1 = await reg.mount(scope1.ctx)
  const lease1 = await reg.acquireScope('standard')
  const key1 = lease1.key

  await unreg1()
  const unreg2 = await reg.register({ id: 'standard', plugins: [{ id: 'c2', name: 'cordis:contribB' }] })
  const lease2 = await reg.acquireScope('standard')
  const keyDiff = lease2.key !== key1
  const countAfterReplace = reg.inspectCompositions().length

  const child = createScope(ctx, {})
  const inherited = reg.composeFrom(child.ctx, scope1.ctx)
  let dupChildThrew = false
  try {
    reg.composeFrom(child.ctx, scope1.ctx)
  } catch (err) {
    dupChildThrew = errInfo(err).msg === 'Child already joined a preset'
  }
  let unscopedChildThrew = false
  try {
    reg.composeFrom(ctx, scope1.ctx)
  } catch (err) {
    unscopedChildThrew = errInfo(err).msg === 'Child preset binding requires a scope'
  }

  await scope1.dispose()
  const countAfterParentDispose = reg.inspectCompositions().length
  await child.dispose()
  await lease1[Symbol.asyncDispose]()
  await lease1[Symbol.asyncDispose]()
  const countAfterChildAndLease1 = reg.inspectCompositions().length

  emit(id, 1, 'mount_replace_retain_and_compose_from', {
    mounted_id: m1.id,
    key_diff: keyDiff,
    count_after_replace: countAfterReplace,
    inherited,
    dup_child_threw: dupChildThrew,
    unscoped_child_threw: unscopedChildThrew,
    count_after_parent_dispose: countAfterParentDispose,
    count_after_child_and_lease1: countAfterChildAndLease1,
  })

  await reg.register({ id: 'minimal', plugins: [{ id: 'm', name: 'cordis:contrib' }] })
  let toolsChangeCount = 0
  ctx.on('tools/change', () => {
    toolsChangeCount += 1
    if (toolsChangeCount === 1) throw new Error('observer boom')
  })
  const scope2 = createScope(ctx, {})
  await reg.mount(scope2.ctx, 'standard')
  const rec = await reg.recompose(scope2.ctx, 'minimal')
  const rootInspect = reg.inspectCompositions(ctx)
  const scope2Inspect = reg.inspectCompositions(scope2.ctx).map(r => r.id)
  const presetFree = reg.composeFrom(createScope(ctx, {}).ctx, ctx)
  await lease2[Symbol.asyncDispose]()
  await unreg2()
  const countFinal = reg.inspectCompositions().length
  emit(id, 2, 'recompose_tools_change_and_lease_dispose', {
    recomposed_id: rec.id,
    composed_preset: reg.composedPreset(scope2.ctx),
    tools_change_count: toolsChangeCount,
    root_inspect_len: rootInspect.length,
    scope2_inspect: scope2Inspect,
    preset_free_is_undef: presetFree === undefined,
    count_final: countFinal,
  })
  await scope2.dispose()
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_select_serialization_and_turn_lock'
  const ctx = await setupHarness('standard')
  const reg = ctx.agentPresets
  await reg.register({ id: 'standard', plugins: [{ id: 's', name: 'cordis:contrib' }] })
  const unregMin1 = await reg.register({ id: 'minimal', plugins: [{ id: 'm1', name: 'cordis:contrib' }] })
  await reg.register({ id: 'broken', plugins: [{ id: 'b', name: 'missing-plugin-broken' }] })

  const events: Array<{ sid: string; preset: string }> = []
  ctx.on('agent-preset/selected', (sid, preset) => {
    events.push({ sid: String(sid), preset })
  })

  const session = ctx.sessions.create(SessionId('s1'))
  const agentScope = createScope(ctx, {})
  const agent = { id: 's1', session, ctx: agentScope.ctx } as never
  await reg.mount(agentScope.ctx, 'standard')

  const sel1 = await reg.select(agent, 'minimal')
  const countAfter1 = events.length
  const sel2 = await reg.select(agent, 'minimal')
  const countAfterRepeat = events.length
  await unregMin1()
  await reg.register({ id: 'minimal', plugins: [{ id: 'm2', name: 'cordis:contribB' }] })
  const sel3 = await reg.select(agent, 'minimal')
  const countAfterReplace = events.length

  emit(id, 1, 'select_blank_idempotent_and_event', {
    sel1,
    sel2,
    sel3,
    session_preset: reg.presetForSession(session),
    count_after_1: countAfter1,
    count_after_repeat: countAfterRepeat,
    count_after_replace: countAfterReplace,
    last_event: events[events.length - 1],
  })

  const settled = await Promise.allSettled([
    reg.select(agent, 'broken'),
    reg.select(agent, 'standard'),
  ])
  const firstCode = settled[0].status === 'rejected' ? errInfo(settled[0].reason).code : null
  const secondVal = settled[1].status === 'fulfilled' ? settled[1].value : null

  session.append('turn/start', { turn: 1 })
  let lockedCode: string | null = null
  let lockedMsg = ''
  try {
    await reg.select(agent, 'minimal')
  } catch (err) {
    const info = errInfo(err)
    lockedCode = info.code
    lockedMsg = info.msg
  }

  emit(id, 2, 'concurrent_select_recovery_and_locked', {
    first_status: settled[0].status,
    first_code: firstCode,
    second_status: settled[1].status,
    second_val: secondVal,
    composed_after: reg.composedPreset(agentScope.ctx),
    session_after: reg.presetForSession(session),
    locked_code: lockedCode,
    locked_msg: lockedMsg,
  })
  await agentScope.dispose()
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

main()
