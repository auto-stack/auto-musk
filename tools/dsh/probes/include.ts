import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Context, FiberState } from '@deepseek-ai/cordis'

const _require = createRequire(new URL('./rc/vendor/include/package.json', import.meta.url))
const yaml = _require('js-yaml') as { dump(obj: unknown, opts?: unknown): string; load(str: string, opts?: unknown): unknown }
import Loader, { Group, type EntryChange, type EntryOptions } from '@deepseek-ai/cordis-plugin-loader'
import Include, { applyEntryPatches, ConfigFileError, entryListSchema } from '@deepseek-ai/cordis-plugin-include'
import {
  applyChanges,
  applyJournal,
  detach,
  diffOptions,
  flatten,
  merge,
  mergeRecords,
  place,
  reconcile,
  record,
  type Journal,
} from './rc/vendor/include/src/journal.ts'
import {
  ensureIds,
  ensureInsertIds,
  PatchIndex,
  routeJournal,
  type PatchOptions,
} from './rc/vendor/include/src/patch.ts'

const rawStdoutLog = console.log.bind(console)

function trace(c: string, step: number, op: string, payload: Record<string, unknown>) {
  rawStdoutLog(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string) {
  rawStdoutLog(`CASE_PASS|${c}`)
}

function runCase1() {
  const c = 'case_1_v01_journal_diff_merge_flatten_apply_reconcile'

  // Step 1: diffOptions, mergeRecords, merge, record, flatten, applyChanges, detach, place
  const legacy: EntryOptions = { id: 'e1', name: 'x', k1: 1, oldOnly: 9 }
  const nextOpt: EntryOptions = { id: 'e2', name: 'x', k1: 2, k2: 'hi' }
  const delta = diffOptions(legacy, nextOpt)
  assert.equal('id' in delta, false)
  assert.equal('name' in delta, false)
  assert.equal(delta.k1, 2)
  assert.equal(delta.k2, 'hi')
  assert.equal('oldOnly' in delta, true)
  assert.equal(delta.oldOnly, undefined)

  const mCreateRemove = mergeRecords(
    { kind: 'upsert', created: true, parent: null, position: 0, changes: { a: 1 } },
    { kind: 'remove' },
  )
  const mPersistedRemove = mergeRecords(
    { kind: 'upsert', created: false, parent: null, position: 0, changes: { a: 1 } },
    { kind: 'remove' },
  )
  const mRemoveUpsert = mergeRecords(
    { kind: 'remove' },
    { kind: 'upsert', created: true, parent: 'g', position: 1, changes: { a: 10 } },
  )
  const mRelocate = mergeRecords(
    { kind: 'upsert', created: true, parent: null, position: 0, changes: { a: 1 } },
    { kind: 'upsert', created: false, parent: 'g2', position: 2, changes: { b: 2 } },
  )

  const j: Journal = new Map()
  const grpRoot = { data: [{ id: 'r1', name: 'a', val: 1 }] } as any
  record(j, { id: 'r1', group: grpRoot, options: grpRoot.data[0] } as EntryChange, null)
  record(j, { id: 'r1', group: grpRoot } as EntryChange, null)
  assert.equal(j.size, 0)

  const rowA = { id: 'a', name: 'n', x: 1 } as any
  const rowALeg = { id: 'a', name: 'n', x: 0 } as any
  const grpMove = { data: [rowA] } as any
  record(j, { id: 'a', group: grpMove, options: rowA, legacy: rowALeg, from: {} } as unknown as EntryChange, 'g1')
  const recA = j.get('a')!

  const tree: EntryOptions[] = [
    { id: 'r', name: 'cordis:ex', config: { v: 1 } },
    { id: 'g', name: 'cordis:group', group: true, config: [{ id: 'c1', name: 'cordis:ex', config: { v: 2 } }] },
  ]
  const flat1 = flatten(tree)
  const target: any = { id: 't', keep: 1, drop: 2 }
  applyChanges(target, { drop: undefined, keep: 3, skipMe: 9 }, (k) => k !== 'skipMe')
  const detached = detach(tree, 'c1')
  const placedOk = place(tree, detached!, 'g', 99)
  const placedBad = place(tree, { id: 'z', name: 'x' }, 'missing', 0)

  trace(c, 1, 'journal_diff_merge_record_flatten', {
    delta_keys: Object.keys(delta).sort(),
    old_only_in_delta: 'oldOnly' in delta,
    create_remove_undef: mCreateRemove === undefined,
    persisted_remove_kind: mPersistedRemove?.kind ?? null,
    remove_upsert_created: mRemoveUpsert?.kind === 'upsert' ? mRemoveUpsert.created : null,
    reloc_parent: mRelocate?.kind === 'upsert' ? mRelocate.parent : null,
    reloc_pos: mRelocate?.kind === 'upsert' ? mRelocate.position : null,
    rec_a_parent: recA.kind === 'upsert' ? recA.parent : null,
    rec_a_x: recA.kind === 'upsert' ? recA.changes.x : null,
    flat_size: flat1.size,
    flat_c1_parent: flat1.get('c1')?.parent ?? null,
    target_has_drop: 'drop' in target,
    target_keep: target.keep,
    target_has_skip: 'skipMe' in target,
    placed_ok: placedOk,
    placed_bad: placedBad,
  })

  // Step 2: applyJournal + reconcile conflicts
  const warnings: string[] = []
  const warn = (fmt: string, ...args: any[]) => warnings.push(`${fmt}:${args.join(',')}`)
  const data2: EntryOptions[] = [
    { id: 'r1', name: 'ex', v: 1 },
    { id: 'r2', name: 'ex', v: 2 },
    { id: 'g1', name: 'cordis:group', group: true, config: [] },
  ]
  const jApply: Journal = new Map([
    ['r2', { kind: 'remove' }],
    ['r1', { kind: 'upsert', created: false, parent: 'g1', position: 0, changes: { v: 10 } }],
    ['r3', { kind: 'upsert', created: true, parent: null, position: 1, changes: { name: 'new' } }],
    ['badAdd', { kind: 'upsert', created: true, parent: 'nope', position: 0, changes: { name: 'bad' } }],
    ['r1', { kind: 'upsert', created: false, parent: 'g1', position: 0, changes: { v: 10 } }],
  ])
  applyJournal(data2, jApply, undefined, warn)
  // Test bad move rollback preserves entry in original parent
  applyJournal(data2, new Map([['r1', { kind: 'upsert', created: false, parent: 'nope', position: 0, changes: {} }]]), undefined, warn)
  const flatAfterApply = flatten(data2)

  const baseData: EntryOptions[] = [
    { id: 'rm_ok', name: 'a', v: 1 },
    { id: 'rm_mod', name: 'a', v: 1 },
    { id: 'rm_file', name: 'a', v: 1 },
    { id: 'key_both', name: 'a', x: 1, y: 1 },
    { id: 'mv_both', name: 'a' },
    { id: 'gA', name: 'cordis:group', group: true, config: [] },
    { id: 'gB', name: 'cordis:group', group: true, config: [] },
    { id: 'gC', name: 'cordis:group', group: true, config: [] },
  ]
  const theirsData: EntryOptions[] = [
    { id: 'rm_mod', name: 'a', v: 2 },
    { id: 'rm_add', name: 'a', v: 1 },
    { id: 'key_both', name: 'a', x: 2, y: 1 },
    { id: 'gA', name: 'cordis:group', group: true, config: [{ id: 'mv_both', name: 'a' }] },
    { id: 'gB', name: 'cordis:group', group: true, config: [] },
    { id: 'gC', name: 'cordis:group', group: true, config: [] },
  ]
  const jRec: Journal = new Map([
    ['rm_ok', { kind: 'remove' }],
    ['rm_mod', { kind: 'remove' }],
    ['rm_add', { kind: 'remove' }],
    ['rm_file', { kind: 'upsert', created: false, parent: undefined, position: 0, changes: { v: 9 } }],
    ['key_both', { kind: 'upsert', created: false, parent: undefined, position: 0, changes: { x: 3, y: 3 } }],
    ['mv_both', { kind: 'upsert', created: false, parent: 'gB', position: 0, changes: {} }],
    ['rt_new', { kind: 'upsert', created: true, parent: null, position: 0, changes: { name: 'ex' } }],
    ['patch_owned', { kind: 'remove' }],
  ])
  const conflicts = reconcile(jRec, flatten(baseData), flatten(theirsData), (id) => id !== 'patch_owned')

  trace(c, 2, 'journal_apply_and_reconcile', {
    apply_ids: Array.from(flatAfterApply.keys()),
    r1_parent: flatAfterApply.get('r1')?.parent ?? null,
    r1_v: flatAfterApply.get('r1')?.options.v ?? null,
    warn_count: warnings.length,
    conflict_reasons: conflicts.map((x) => `${x.id}:${x.reason}`),
    remaining_journal_keys: Array.from(jRec.keys()),
    key_both_remaining: jRec.get('key_both')?.kind === 'upsert' ? jRec.get('key_both')?.changes : null,
  })
  casePass(c)
}

function runCase2() {
  const c = 'case_2_v02_patch_ensure_apply_index_and_route'

  // Step 1: ensureIds, ensureInsertIds, applyPatches
  const seed: EntryOptions[] = [
    { id: 'a', name: 'cordis:ex', config: { n: 1 } },
    { id: 'g', name: 'cordis:group', group: true, config: [{ id: 'g1', name: 'cordis:ex', config: { n: 2 } }] },
  ]
  const rawPatches: PatchOptions[] = [
    { id: 'a', name: 'cordis:ex', disabled: true },
    { id: 'a', name: 'wrong:name', config: { n: 99 } },
    { id: 'missing', disabled: true },
    { disabled: true },
    { insert: [{ name: 'cordis:ex', config: { n: 3 } }] },
    { id: 'g', insert: [{ name: 'cordis:ex', config: { n: 4 } }] },
    { id: 'a', insert: [{ id: 'bad', name: 'cordis:ex' }] },
    { id: 'no_grp', insert: [{ id: 'bad2', name: 'cordis:ex' }] },
  ]
  ensureIds(seed, () => false)
  ensureInsertIds(rawPatches, () => false)
  const pWarn: string[] = []
  const patched = applyEntryPatches(seed, rawPatches, (fmt, ...args) => pWarn.push(`${fmt}:${args.length}`))

  assert.equal(seed[0]!.disabled, undefined)
  const rootInsertedId = (rawPatches[4]!.insert![0]! as any).id
  assert.equal(typeof rootInsertedId === 'string' && rootInsertedId.length === 8, true)

  trace(c, 1, 'ensure_ids_and_apply_patches', {
    patched_len: patched.length,
    a_disabled: patched[0]!.disabled ?? null,
    a_config_n: patched[0]!.config?.n ?? null,
    g_len: (patched[1]!.config as EntryOptions[]).length,
    seed_untouched: seed[0]!.disabled === undefined && seed.length === 2,
    warn_count: pWarn.length,
    inserted_has_ids: rawPatches[4]!.insert!.every((e) => typeof e.id === 'string' && e.id.length === 8),
  })

  // Step 2: PatchIndex & routeJournal
  const fData: EntryOptions[] = [
    { id: 'fa', name: 'ex', v: 1, flag: false },
    { id: 'fg', name: 'cordis:group', group: true, config: [] },
  ]
  const fPatches: PatchOptions[] = [
    { id: 'fa', flag: true },
    { insert: [{ id: 'ia', name: 'ex', v: 10 }] },
    { id: 'fg', insert: [{ id: 'ig', name: 'cordis:group', group: true, config: [] }] },
  ]
  const pidx = new PatchIndex(fPatches)
  const oNull = pidx.entry(null).type
  const oIa = pidx.entry('ia').type
  const oFa = pidx.entry('fa').type
  const oFlag = pidx.key('fa', 'flag').type
  const oV = pidx.key('fa', 'v').type
  const rWarns: string[] = []

  const rJournal: Journal = new Map([
    ['fa', { kind: 'upsert', created: false, parent: undefined, position: 0, changes: { v: 2, flag: false } }],
    ['ia', { kind: 'upsert', created: false, parent: 'ig', position: 0, changes: { v: 20 } }],
    ['new_root', { kind: 'upsert', created: true, parent: null, position: 1, changes: { name: 'ex', v: 5 } }],
  ])
  const changedPatch = routeJournal(rJournal, fData, fPatches, (fmt, ...args) => rWarns.push(`${fmt}:${args.length}`))

  trace(c, 2, 'patch_index_and_route_journal', {
    owner_types: [oNull, oIa, oFa, oFlag, oV],
    file_owned_checks: [pidx.fileOwned('fa', 'flag'), pidx.fileOwned('fa', 'v'), pidx.fileOwned('ia', null)],
    changed_patch: changedPatch,
    file_fa_v: fData[0]!.v,
    file_fa_flag: fData[0]!.flag,
    patch0_flag: fPatches[0]!.flag,
    root_insert_len: fPatches[1]!.insert!.length,
    nested_ig_child_v: fPatches[2]!.insert![0]!.config[0].v,
    file_root_len: fData.length,
    r_warns: rWarns.length,
  })
  casePass(c)
}

async function runCase3And4() {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-include-probe-'))
  const ctx = new Context() as any
  ctx.baseUrl = pathToFileURL(dir).href + '/'
  await ctx.plugin(Loader)
  ctx.loader.builtins.include = Include
  ctx.loader.builtins.group = Group
  const counts: Record<string, number> = { ex: 0, counted: 0 }
  ctx.loader.builtins.ex = (_c: Context, cfg: any) => {
    counts.ex++
    return undefined
  }
  ctx.loader.builtins.counted = (_c: Context, _cfg: any) => {
    counts.counted++
    return undefined
  }

  try {
    // ========================================================================
    // Case 3: Include lifecycle, YAML !!js, initial, concurrent merge, conflict, recovery
    // ========================================================================
    const c3 = 'case_3_v03_include_lifecycle_merge_conflict_and_recovery'

    // Step 1: YAML + !!js schema round-trip, unsupported ext & missing error, initial + merge + conflict
    const yamlSample = yaml.dump(
      [{ id: 'y1', name: 'cordis:ex', config: { value: { __jsExpr: '40 + 2' } } }],
      { schema: entryListSchema },
    )
    const yamlLoaded = yaml.load(yamlSample, { schema: entryListSchema }) as EntryOptions[]
    assert.equal((yamlLoaded[0]!.config as any).value.__jsExpr, '40 + 2')

    const c3Dir = join(dir, 'c3')
    await writeFile(join(dir, 'placeholder'), '')
    const { mkdir } = await import('node:fs/promises')
    await mkdir(c3Dir, { recursive: true })

    // Unsupported extension check
    let badExtMsg = ''
    try {
      new Include(ctx, { path: './c3/bad.txt' })
    } catch (e: any) {
      badExtMsg = e?.message ?? ''
    }

    // YAML initial fallback with !!js
    const yFile = join(c3Dir, 'init.yml')
    const yIncId = await ctx.loader.create({
      id: 'c3y',
      name: 'cordis:include',
      config: {
        path: './c3/init.yml',
        initial: [{ id: 'ye1', name: 'cordis:ex', config: { v: { __jsExpr: '21 + 21' } } }],
      },
    })
    await ctx.loader.await()
    const yInc = ctx.loader.resolve(yIncId).subtree as Include
    const yVal = (yInc.store.ye1!.fiber!.effectiveConfig as any).v
    const yText = await readFile(yFile, 'utf8')

    // Missing file without initial fails
    let missingErr = ''
    const missFib = ctx.plugin(Include, { path: './c3/missing.json' })
    try {
      await missFib.await()
    } catch (e: any) {
      missingErr = e?.message ?? ''
    }
    await missFib.dispose().catch(() => {})

    // Concurrent merge & conflict on JSON
    const jFile = join(c3Dir, 'root.json')
    const row = (id: string, value: number): EntryOptions => ({ id, name: 'cordis:ex', config: { value } })
    await writeFile(jFile, JSON.stringify([row('a', 1), row('b', 1)]))
    const incId = await ctx.loader.create({ id: 'c3j', name: 'cordis:include', config: { path: './c3/root.json' } })
    await ctx.loader.await()
    const inc = ctx.loader.resolve(incId).subtree as Include

    await writeFile(jFile, JSON.stringify([row('a', 1), row('b', 3)]))
    await Promise.all([inc.refresh(), inc.update('a', { config: { value: 2 } })])
    await inc.flush()
    const mergedDisk = JSON.parse(await readFile(jFile, 'utf8')) as EntryOptions[]
    const mergedA = (inc.store.a!.fiber!.effectiveConfig as any).value
    const mergedB = (inc.store.b!.fiber!.effectiveConfig as any).value

    const errorsSeen: string[] = []
    const origError = inc.ctx.logger.error.bind(inc.ctx.logger)
    ;(inc.ctx.logger as any).error = (...args: any[]) => {
      errorsSeen.push(String(args[0] ?? ''))
      return origError(...args)
    }
    await writeFile(jFile, JSON.stringify([row('a', 5), row('b', 3)]))
    await inc.update('a', { config: { value: 4 } })
    await inc.flush()
    const conflictValA = (inc.store.a!.fiber!.effectiveConfig as any).value

    trace(c3, 1, 'include_yaml_js_initial_merge_conflict', {
      has_bad_ext: badExtMsg.includes('not supported'),
      yaml_has_js_tag: yText.includes('!!js'),
      yaml_eval_v: yVal,
      has_missing_err: missingErr.includes('config file not found'),
      merged_a: mergedA,
      merged_b: mergedB,
      merged_disk_a: mergedDisk[0]!.config.value,
      merged_disk_b: mergedDisk[1]!.config.value,
      conflict_val_a: conflictValA,
      conflict_logged: errorsSeen.some((m) => m.includes('config conflict')),
    })

    // Step 2: Missing/invalid parse recovery, file-driven removal text preservation, stop() drain
    await rm(jFile)
    await inc.update('a', { config: { value: 9 } })
    let unsavedMsg = ''
    try {
      await inc.flush()
    } catch (e: any) {
      unsavedMsg = e?.message ?? ''
    }
    await writeFile(jFile, '{')
    let parseMsg = ''
    try {
      await inc.refresh()
    } catch (e: any) {
      parseMsg = `${e?.name ?? ''}:${e?.message ?? ''}`
    }
    assert.equal(await readFile(jFile, 'utf8'), '{')

    await writeFile(jFile, JSON.stringify([row('a', 5), row('c', 1)]))
    await inc.refresh()
    await inc.flush()
    const recoveredDisk = JSON.parse(await readFile(jFile, 'utf8')) as EntryOptions[]

    const edited4 = JSON.stringify([row('a', 9)], null, 4) + '\n'
    await writeFile(jFile, edited4)
    await inc.refresh()
    const cRemoved = inc.store.c === undefined
    const preservedText = (await readFile(jFile, 'utf8')) === edited4

    await inc.update('a', { config: { value: 11 } })
    await inc.stop()
    const finalDisk = JSON.parse(await readFile(jFile, 'utf8')) as EntryOptions[]

    trace(c3, 2, 'include_missing_invalid_remove_stop', {
      has_unsaved_err: unsavedMsg.includes('unsaved change'),
      has_parse_err: parseMsg.includes('failed to parse') && parseMsg.includes('ConfigFileError'),
      recovered_ids: recoveredDisk.map((r) => r.id),
      recovered_a: recoveredDisk[0]!.config.value,
      c_removed: cRemoved,
      preserved_text: preservedText,
      final_stop_a: finalDisk[0]!.config.value,
    })
    casePass(c3)

    // ========================================================================
    // Case 4: Patch writeback, anonymous IDs, config update, cross-tree move
    // ========================================================================
    const c4 = 'case_4_v04_include_patches_anon_ids_and_cross_tree_move'

    const c4Dir = join(dir, 'c4')
    await mkdir(c4Dir, { recursive: true })
    const pFile = join(c4Dir, 'parent.json')
    const innerFile = join(c4Dir, 'inner.json')
    const innerOriginal = JSON.stringify([row('ia', 1)])
    await writeFile(innerFile, innerOriginal)
    await writeFile(pFile, JSON.stringify([]))

    const pId = await ctx.loader.create({ id: 'c4p', name: 'cordis:include', config: { path: './c4/parent.json' } })
    await ctx.loader.await()
    const pInc = ctx.loader.resolve(pId).subtree as Include

    const chId = await pInc.create({
      id: 'child',
      name: 'cordis:include',
      config: {
        path: './inner.json',
        patches: [{ id: 'ia', disabled: true }, { insert: [row('ib', 1)] }],
      },
    })
    await ctx.loader.await()
    const childInc = ctx.loader.resolve(chId).subtree as Include
    await childInc.update('ia', { disabled: false })
    await childInc.update('ib', { config: { value: 2 } })
    await childInc.flush()
    await pInc.flush()
    const parentDiskAfterPatch = JSON.parse(await readFile(pFile, 'utf8')) as EntryOptions[]
    const innerUnchanged = (await readFile(innerFile, 'utf8')) === innerOriginal

    // Anonymous id stability + Include config update
    const anonFile = join(c4Dir, 'anon.json')
    const anonCfg = { path: './c4/anon.json', patches: [{ insert: [{ name: 'cordis:ex', config: { value: 2 } }] }] }
    await writeFile(anonFile, JSON.stringify([{ name: 'cordis:ex', config: { value: 1 } }]))
    const aId = await ctx.loader.create({ id: 'c4a', name: 'cordis:include', config: anonCfg })
    await ctx.loader.await()
    const aInc = ctx.loader.resolve(aId).subtree as Include
    const fibersBefore = Object.values(aInc.store).map((e) => e.fiber)
    await ctx.loader.update(aId, { config: { ...anonCfg, enableLogs: true } })
    await aInc.flush()
    const fibersAfter = Object.values(aInc.store).map((e) => e.fiber)
    const sameFibers = fibersBefore.length === 2 && fibersBefore.every((f, idx) => f === fibersAfter[idx])
    const enableLogsAfter = aInc.enableLogs

    trace(c4, 1, 'patches_writeback_anon_ids_config_update', {
      inner_unchanged: innerUnchanged,
      parent_patch0_disabled: parentDiskAfterPatch[0]!.config.patches[0].disabled,
      parent_patch1_val: parentDiskAfterPatch[0]!.config.patches[1].insert[0].config.value,
      child_ia_val: (childInc.store.ia!.fiber!.effectiveConfig as any).value,
      child_ib_val: (childInc.store.ib!.fiber!.effectiveConfig as any).value,
      anon_fiber_count: fibersBefore.length,
      same_fibers: sameFibers,
      enable_logs_after: enableLogsAfter,
    })

    // Step 2: Cross-tree move, duplicate id collision rejection, and group member transfer + remove
    const mvFile = join(c4Dir, 'move.json')
    await writeFile(mvFile, JSON.stringify([{ id: 'g', name: 'cordis:group', group: true, config: [row('dup', 1)] }]))
    const mvId = await ctx.loader.create({ id: 'c4m', name: 'cordis:include', config: { path: './c4/move.json' } })
    await ctx.loader.await()
    const mvInc = ctx.loader.resolve(mvId).subtree as Include

    counts.counted = 0
    const singleId = await ctx.loader.create({ id: 'mv1', name: 'cordis:counted', config: { value: 1 } })
    await ctx.loader.await()
    const singleEntry = ctx.loader.store[singleId]!
    await ctx.loader.update(singleId, { config: { value: 2 } }, `${mvId}:g`)
    await mvInc.flush()
    const singleMovedSameRef = mvInc.store[singleId] === singleEntry && !(singleId in ctx.loader.store)
    const singleActive = singleEntry.fiber?.state === FiberState.ACTIVE
    const singleCalls = counts.counted

    // Duplicate collision check
    await ctx.loader.create({ id: 'dup', name: 'cordis:ex', config: { value: 2 } } as EntryOptions)
    await ctx.loader.await()
    let dupRejected = false
    try {
      await ctx.loader.update('dup', {}, `${mvId}:g`)
    } catch (e: any) {
      dupRejected = String(e?.message ?? '').includes('already exists in the target tree')
    }
    const dupStaysRoot = ctx.loader.root.data.some((o: EntryOptions) => o.id === 'dup')
    const dupTargetVal = (mvInc.store.dup!.fiber!.effectiveConfig as any).value

    // Group + member transfer & cascade remove (inline innerM inside outerG)
    counts.counted = 0
    const outerId = await ctx.loader.create({
      id: 'outerG',
      name: 'cordis:group',
      group: true,
      config: [{ id: 'innerM', name: 'cordis:counted', config: { value: 7 } }],
    })
    await ctx.loader.await()
    const innerId = 'innerM'
    const grpEntry = ctx.loader.store[outerId]!
    const memEntry = ctx.loader.store[innerId]!
    await ctx.loader.update(outerId, {}, `${mvId}:g`)
    await mvInc.flush()
    const grpSameRef = mvInc.store[outerId] === grpEntry && mvInc.store[innerId] === memEntry
    const grpSubtreeUpdated = grpEntry.subgroup?.tree === mvInc
    const grpMoveCalls = counts.counted
    const mvDiskMid = JSON.parse(await readFile(mvFile, 'utf8')) as EntryOptions[]

    ctx.loader.remove(`${mvId}:${outerId}`)
    await mvInc.flush()
    const memberDeactivated = memEntry.fiber?.state !== FiberState.ACTIVE
    const mvDiskEnd = JSON.parse(await readFile(mvFile, 'utf8')) as EntryOptions[]

    trace(c4, 2, 'cross_tree_move_collision_and_group_transfer', {
      single_moved_same_ref: singleMovedSameRef,
      single_active: singleActive,
      single_calls: singleCalls,
      dup_rejected: dupRejected,
      dup_stays_root: dupStaysRoot,
      dup_target_val: dupTargetVal,
      grp_same_ref: grpSameRef,
      grp_subtree_updated: grpSubtreeUpdated,
      grp_move_calls: grpMoveCalls,
      mid_g_ids: (mvDiskMid[0]!.config as EntryOptions[]).map((o) => o.id),
      member_deactivated: memberDeactivated,
      end_g_ids: (mvDiskEnd[0]!.config as EntryOptions[]).map((o) => o.id),
    })
    casePass(c4)
  } finally {
    await ctx.fiber.dispose()
    await rm(dir, { recursive: true, force: true, maxRetries: 3 })
  }
}

runCase1()
runCase2()
await runCase3And4()
rawStdoutLog('ALL_SPEC_PASS|4')
