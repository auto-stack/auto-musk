import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import Storage, { StorageError, storageBackendServiceKey } from '@deepseek-ai/dsh-storage'
import type { KvUnit, KvUnitDescriptor, StorageBackend } from '@deepseek-ai/dsh-storage'
import * as StorageDomain from '@deepseek-ai/dsh-storage-domain'
import { DomainError, defineDomain, descriptorOf, domainTable } from '@deepseek-ai/dsh-storage-domain'

const _req = createRequire(
  path.join(path.dirname(fileURLToPath(import.meta.url)), 'rc', 'packages', 'storage', 'storage-domain', 'package.json'),
)
const { z } = _req('zod') as {
  z: {
    object: (s: Record<string, unknown>) => { nullable: () => unknown; parse: (v: unknown) => unknown; safeParse: (v: unknown) => { success: boolean } }
    string: () => { nullable: () => unknown; parse: (v: unknown) => unknown; safeParse: (v: unknown) => { success: boolean } }
    number: () => unknown
  }
}

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

function errObj(err: unknown): Record<string, unknown> {
  const e = err as { name?: string; code?: string; detail?: unknown }
  const out: Record<string, unknown> = {
    name: e.name ?? '',
    code: e.code ?? '',
  }
  if (e.detail !== undefined) out.detail = e.detail
  return out
}

interface MockUnitOpts {
  initial?: { tables: Record<string, Record<string, unknown>>; global: unknown }
  withBackup?: boolean
  failWithUnknownState?: boolean
}

function makeMockBackend(opts: MockUnitOpts = {}): {
  backend: StorageBackend
  log: string[]
  closedCount: () => number
  backedUp: string[]
  poisonRef: { active: boolean }
} {
  const log: string[] = []
  const backedUp: string[] = []
  const poisonRef = { active: Boolean(opts.failWithUnknownState) }
  let closes = 0
  const backend: StorageBackend = {
    kv: {
      async open(desc: KvUnitDescriptor): Promise<KvUnit> {
        log.push(`open:${desc.name}`)
        const state = opts.initial ?? { tables: {}, global: null }
        const unit: KvUnit = {
          async loadAll() {
            return state
          },
          async putRecord(table, key, value) {
            if (poisonRef.active) throw new StorageError('unknown-state', 'medium poisoned')
            log.push(`put:${table}:${key}:${JSON.stringify(value)}`)
          },
          async deleteRecord(table, key) {
            if (poisonRef.active) throw new StorageError('unknown-state', 'medium poisoned')
            log.push(`del:${table}:${key}`)
          },
          async deleteRecords(table, keys) {
            if (poisonRef.active) throw new StorageError('unknown-state', 'medium poisoned')
            log.push(`delMany:${table}:${keys.join(',')}`)
          },
          ...(opts.withBackup
            ? {
                async backupRecord(table: string, key: string): Promise<string> {
                  const dest = `backup/${table}/${key}.bak`
                  backedUp.push(dest)
                  return dest
                },
              }
            : {}),
          async setGlobal(value) {
            if (poisonRef.active) throw new StorageError('unknown-state', 'medium poisoned')
            log.push(`global:${JSON.stringify(value)}`)
          },
          async close() {
            closes += 1
            log.push(`close:${desc.name}`)
          },
        }
        return unit
      },
    },
    async close() {},
  }
  return { backend, log, closedCount: () => closes, backedUp, poisonRef }
}

function makeItemSchema() {
  return z.object({ count: z.number() })
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_spec_validation_and_descriptor'
  const spec = defineDomain({
    name: 'sample',
    version: 2,
    compatibleVersions: [0, 1],
    layout: 'per-record',
    invalidRecords: 'backup-and-skip',
    global: { schema: z.string(), initial: 'init' },
    tables: { items: domainTable(makeItemSchema() as never) },
  })
  const desc = descriptorOf(spec)
  trace(c, 1, 'valid_spec_and_descriptor', {
    descName: desc.name,
    descVersion: desc.version,
    descTables: desc.tables,
    descHasGlobal: desc.hasGlobal,
    descLayout: desc.layout,
    descCompat: desc.compatibleVersions,
  })

  const badSpecs: Array<() => unknown> = [
    () => defineDomain({ name: 'BadName', version: 1, tables: {} }),
    () => defineDomain({ name: 'ok', version: -1, tables: {} }),
    () => defineDomain({ name: 'ok', version: 1, compatibleVersions: [1], tables: {} }),
    () => defineDomain({ name: 'ok', version: 1, layout: 'bad' as never, tables: {} }),
    () => defineDomain({ name: 'ok', version: 1, invalidRecords: 'drop' as never, tables: {} }),
    () => defineDomain({ name: 'ok', version: 1, tables: { 'Bad-Table': domainTable(makeItemSchema() as never) } }),
    () => defineDomain({ name: 'ok', version: 1, global: { schema: z.string().nullable() as never, initial: null }, tables: {} }),
  ]
  const rejected = badSpecs.map((fn) => {
    try {
      fn()
      return false
    } catch {
      return true
    }
  })
  trace(c, 2, 'invalid_specs_rejected', { rejected })
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_open_reads_writes_and_events'
  const ctx = new Context()
  await ctx.plugin(Storage)
  const mem = makeMockBackend()
  ctx.storage.backend.register('mem', mem.backend)
  ctx.provide(storageBackendServiceKey('mem'), true as never)
  await ctx.plugin(StorageDomain, { backend: 'mem' })

  const events: Array<Record<string, unknown>> = []
  let throwOnce = true
  const warnings: string[] = []
  const origWarn = ctx.logger.warn.bind(ctx.logger)
  ctx.logger.warn = (m: string) => {
    warnings.push(String(m))
    return undefined as never
  }
  ctx.on('domain/changed', (ev) => {
    events.push({ domain: ev.domain, table: ev.table, key: ev.key, op: ev.operation })
    if (throwOnce) {
      throwOnce = false
      throw new Error('listener boom')
    }
  })

  const spec = defineDomain({
    name: 'notes',
    version: 1,
    global: { schema: z.string() as never, initial: 'seed' },
    tables: { items: domainTable(makeItemSchema() as never) },
  })
  const dom = await ctx.storage.domain.open(spec)
  const tbl = dom.table('items')
  const initGlobal = dom.global.get()
  await dom.global.set('updated')
  await tbl.put('a', { count: 1 })
  await tbl.put('b', { count: 2 })
  await tbl.put('c', { count: 3 })
  const nextA = await tbl.update('a', cur => ({ count: (cur as { count: number }).count + 10 }))
  const delMissing = await tbl.delete('zzz')
  const delManyCount = await tbl.deleteMany(['b', 'b', 'c', 'missing'])
  ctx.logger.warn = origWarn

  trace(c, 1, 'reads_writes_and_counts', {
    initGlobal,
    afterGlobal: dom.global.get(),
    nextA,
    delMissing,
    delManyCount,
    sizeAfter: tbl.size,
    keysAfter: [...tbl.keys()],
  })
  trace(c, 2, 'events_and_listener_containment', {
    eventCount: events.length,
    events,
    warnCount: warnings.length,
  })
  await dom.close()
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_validation_backup_and_routes'
  const ctx = new Context()
  await ctx.plugin(Storage)
  const mem = makeMockBackend({
    initial: { tables: { items: { bad: { count: 'nope' } } }, global: null },
  })
  const alt = makeMockBackend({
    initial: { tables: { items: { bad: { count: 'nope' }, good: { count: 5 } } }, global: null },
    withBackup: true,
  })
  const bare: StorageBackend = { async close() {} }
  ctx.storage.backend.register('mem', mem.backend)
  ctx.storage.backend.register('alt', alt.backend)
  ctx.storage.backend.register('bare', bare)
  ctx.provide(storageBackendServiceKey('mem'), true as never)
  ctx.provide(storageBackendServiceKey('alt'), true as never)
  ctx.provide(storageBackendServiceKey('bare'), true as never)
  await ctx.plugin(StorageDomain, { backend: 'mem', routes: { derived: 'alt', nokv: 'bare' } })

  const errs: string[] = []
  const origErr = ctx.logger.error.bind(ctx.logger)
  ctx.logger.error = (m: string) => {
    errs.push(String(m))
    return undefined as never
  }

  let invErr: Record<string, unknown> = {}
  try {
    await ctx.storage.domain.open(defineDomain({
      name: 'strict_d',
      version: 1,
      tables: { items: domainTable(makeItemSchema() as never) },
    }))
  } catch (e) {
    invErr = errObj(e)
  }

  let facetErr: Record<string, unknown> = {}
  try {
    await ctx.storage.domain.open(defineDomain({
      name: 'nokv',
      version: 1,
      tables: { items: domainTable(makeItemSchema() as never) },
    }))
  } catch (e) {
    facetErr = errObj(e)
  }

  const derived = await ctx.storage.domain.open(defineDomain({
    name: 'derived',
    version: 1,
    invalidRecords: 'backup-and-skip',
    tables: { items: domainTable(makeItemSchema() as never) },
  }))
  ctx.logger.error = origErr

  let dupErr: Record<string, unknown> = {}
  try {
    await ctx.storage.domain.open(defineDomain({
      name: 'derived',
      version: 1,
      tables: { items: domainTable(makeItemSchema() as never) },
    }))
  } catch (e) {
    dupErr = errObj(e)
  }

  let missKeyErr: Record<string, unknown> = {}
  try {
    await derived.table('items').update('absent', v => v)
  } catch (e) {
    missKeyErr = errObj(e)
  }
  let noGlobalThrown = false
  try {
    void derived.global
  } catch {
    noGlobalThrown = true
  }
  trace(c, 1, 'validation_and_backup', {
    invErr,
    backedUp: alt.backedUp,
    errLogCount: errs.length,
    keptKeys: [...derived.table('items').keys()],
  })
  trace(c, 2, 'routes_facet_dup_and_missing', {
    facetErr,
    dupErr,
    missKeyErr,
    noGlobalThrown,
  })
  await derived.close()
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_quarantine_close_and_unmount'
  const ctx = new Context()
  await ctx.plugin(Storage)
  const mem = makeMockBackend()
  ctx.storage.backend.register('mem', mem.backend)
  ctx.provide(storageBackendServiceKey('mem'), true as never)
  const pf = await ctx.plugin(StorageDomain, { backend: 'mem' })

  const spec = defineDomain({
    name: 'qdom',
    version: 1,
    tables: { items: domainTable(makeItemSchema() as never) },
  })
  const dom = await ctx.storage.domain.open(spec)
  const tbl = dom.table('items')
  await tbl.put('ok', { count: 1 })
  mem.poisonRef.active = true
  let poisonErr: Record<string, unknown> = {}
  try {
    await tbl.put('bad', { count: 2 })
  } catch (e) {
    poisonErr = errObj(e)
  }
  let readQuarantined: Record<string, unknown> = {}
  try {
    tbl.get('ok')
  } catch (e) {
    readQuarantined = errObj(e)
  }
  await dom.close()
  await dom.close()
  let readClosed: Record<string, unknown> = {}
  try {
    tbl.get('ok')
  } catch (e) {
    readClosed = errObj(e)
  }
  trace(c, 1, 'quarantine_and_close', {
    poisonErr,
    readQuarantined,
    readClosed,
    closeCount: mem.closedCount(),
  })

  mem.poisonRef.active = false
  const reopened = await ctx.storage.domain.open(spec)
  const hasBeforeUnmount = ctx.storage.domain.get('qdom') !== undefined
  await pf.dispose()
  let unmountedErr: Record<string, unknown> = {}
  try {
    void ctx.storage.domain
  } catch (e) {
    unmountedErr = errObj(e)
  }
  let reopenedClosed = false
  try {
    reopened.table('items').get('ok')
  } catch (e) {
    reopenedClosed = e instanceof DomainError && e.code === 'closed'
  }
  trace(c, 2, 'reopen_and_plugin_unmount', {
    hasBeforeUnmount,
    unmountedErr,
    reopenedClosed,
    totalCloses: mem.closedCount(),
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
