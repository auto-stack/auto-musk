import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from './rc/vendor/cordis/src/index.ts'
import { Storage } from './rc/packages/storage/storage/src/index.ts'
import { parse, parseRecord, serialize, serializeRecord } from './rc/packages/storage/storage-json/src/format.ts'
import * as StorageJson from './rc/packages/storage/storage-json/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function makeDesc(name: string, version: number, layout?: 'single' | 'per-record', hasGlobal = false, compatibleVersions?: number[]): any {
  const d: any = { name, version, tables: ['items'], hasGlobal }
  if (layout !== undefined) d.layout = layout
  if (compatibleVersions !== undefined) d.compatibleVersions = compatibleVersions
  return d
}

function errCodeOf(text: string, desc: any): string {
  try {
    parse(text, desc)
    return ''
  } catch (e: any) {
    return e?.code ?? ''
  }
}

async function case1(): Promise<void> {
  const id = 'case_1_format_single_and_per_record'
  const state = { version: 1, global: { flag: true }, tables: new Map([['items', new Map([['a', { n: 1 }]])]]) }
  const text = serialize('demo', state)
  const parsed = parse(text, makeDesc('demo', 2, undefined, true, [1]))
  emit(id, 1, 'single_format', {
    parsed_version: parsed.version,
    parsed_item_a: parsed.tables.get('items')?.get('a'),
    bad_json: errCodeOf('{bad', makeDesc('demo', 2, undefined, true)),
    bad_hdr: errCodeOf('{"unit":{"name":"other","version":2},"tables":{}}', makeDesc('demo', 2, undefined, true)),
    bad_ver: errCodeOf(text, makeDesc('demo', 2, undefined, true)),
    arr_tbl: errCodeOf('{"unit":{"name":"demo","version":2},"tables":[]}', makeDesc('demo', 2, undefined, true)),
  })
  const recTxt = serializeRecord(2, { ok: true })
  emit(id, 2, 'record_format', {
    ok_val: parseRecord(recTxt, [2]),
    stale_undef: parseRecord(recTxt, [3]) === undefined,
    bad_undef: parseRecord('not-json', [2]) === undefined,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_single_layout_crud_reopen_and_guards'
  const root = await mkdtemp(join(tmpdir(), 'dsh140-s-'))
  try {
    const be = new StorageJson.JsonStorageBackend(root)
    const d1 = makeDesc('u1', 1, 'single', true)
    const u1 = await be.kv.open(d1)
    const initAll = await u1.loadAll()
    await u1.putRecord('items', 'a', { x: 1 })
    await u1.putRecord('items', 'b', { x: 2 })
    await u1.setGlobal({ g: 'hi' })
    await u1.deleteRecords('items', ['a', 'a', 'missing'])

    let dupOk = true
    try { await be.kv.open(d1) } catch { dupOk = false }
    await u1.close()
    let acCode = ''
    try { await u1.loadAll() } catch (e: any) { acCode = e?.code ?? '' }
    emit(id, 1, 'single_crud_and_guards', {
      init_global: initAll.global,
      dup_rejected: !dupOk,
      closed_code: acCode,
    })

    const u2 = await be.kv.open(makeDesc('u1', 2, 'single', true, [1]))
    const loaded = await u2.loadAll()
    await u2.close()
    await be.close()
    emit(id, 2, 'single_reopen', { reopened: loaded })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_per_record_layout_legacy_bootstrap_and_backup'
  const root = await mkdtemp(join(tmpdir(), 'dsh140-pr-'))
  try {
    const legState = { version: 1, global: null, tables: new Map([['items', new Map([['leg1', { from: 'legacy' }]])]]) }
    await writeFile(join(root, 'u2.json'), serialize('u2', legState), 'utf8')

    const be = new StorageJson.JsonStorageBackend(root)
    const u = await be.kv.open(makeDesc('u2', 2, 'per-record', true, [1]))
    const loaded = await u.loadAll()
    let legacyKept = true
    try { await readFile(join(root, 'u2.json'), 'utf8') } catch { legacyKept = false }

    let badKeyOk = true
    try { await u.putRecord('items', '../bad', {}) } catch { badKeyOk = false }
    await u.putRecord('items', 'k2', { v: 9 })
    await u.setGlobal('gval')
    emit(id, 1, 'bootstrap_and_guard', {
      boot_items: loaded.tables.items,
      legacy_kept: legacyKept,
      unsafe_key_rejected: !badKeyOk,
    })

    const moved = await u.backupRecord!('items', 'leg1')
    const after = await u.loadAll()
    await u.close()
    await be.close()
    emit(id, 2, 'backup_and_reload', {
      has_bak_suffix: moved.includes('.bak.'),
      after_tables: after.tables,
      after_global: after.global,
    })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_cordis_plugin_lifecycle_and_validation'
  const root = await mkdtemp(join(tmpdir(), 'dsh140-c-'))
  try {
    const std = (StorageJson.Config as any)['~standard']
    const missBad = Boolean(std.validate({}).issues)
    const ctx = new Context() as any
    await ctx.plugin(Storage)
    const fib = ctx.plugin(StorageJson, { root })
    await fib.await()
    const be = ctx.storage.backend.get('json')
    let badCode = ''
    try { await be.kv.open(makeDesc('bad/name', 1, 'single', false)) } catch (e: any) { badCode = e?.code ?? '' }
    emit(id, 1, 'mounted_and_validation', {
      plugin_name: StorageJson.name,
      inject: StorageJson.inject,
      missing_root_rejected: missBad,
      registered: be !== undefined && be !== null,
      bad_unit_code: badCode,
    })
    const unit = await be.kv.open(makeDesc('live', 1, 'single', false))
    await fib.dispose()
    let afterCode = ''
    try { await unit.loadAll() } catch (e: any) { afterCode = e?.code ?? '' }
    emit(id, 2, 'disposed', { after_dispose_code: afterCode })
    await ctx.fiber.dispose()
  } finally {
    await rm(root, { recursive: true, force: true })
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

void main()
