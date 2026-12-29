// Behavioral trace probe for PLAN-174 (`@deepseek-ai/dsh-host-plugin-inventory`).
import { Context } from '@deepseek-ai/cordis'
import { remoteMethods } from '@deepseek-ai/dsh-typert-protocol'
import PluginInventoryGateway, {
  pluginEntryId,
  readPluginInventory,
} from './rc/packages/host/plugin-inventory/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function makeEntry(
  id: string,
  name: string,
  group: boolean,
  disabled: boolean,
  baseUrl: string | undefined,
  fiberState: number | undefined,
  failErr?: unknown,
) {
  return {
    id,
    disabled,
    options: { name, group },
    parent: { tree: { ctx: { baseUrl } } },
    fiber: fiberState === undefined ? undefined : {
      state: fiberState,
      await: () => failErr === undefined ? Promise.resolve() : Promise.reject(failErr),
    },
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_entries_and_phases'
  const id = pluginEntryId('entry-alpha')
  const entries = [
    makeEntry('e-grp', 'group-mod', true, false, undefined, 2),
    makeEntry('e-pend', 'mod-pend', false, false, 'file:///app/', 0),
    makeEntry('e-load', 'mod-load', false, false, undefined, 1),
    makeEntry('e-act', 'mod-act', false, false, 'file:///app/', 2),
    makeEntry('e-disp', 'mod-disp', false, true, undefined, 4),
    makeEntry('e-unl', 'mod-unl', false, false, undefined, 5),
    makeEntry('e-none', 'mod-none', false, true, undefined, undefined),
  ]
  const ctx = new Context()
  ctx.provide('loader', { entries: () => entries.values() } as never)
  ctx.provide('pluginPackages', {
    metaOf: (name: string, base: string) => name === 'mod-act' ? { title: { en: 'Active' }, base } : undefined,
  } as never)
  const snap = await readPluginInventory(ctx)
  emit(cid, 1, 'plugin_entry_id_and_phases', { id, snap })

  const ctxMgmt = new Context()
  ctxMgmt.provide('loader', { entries: () => [makeEntry('e-1', 'm1', false, false, undefined, 2)].values() } as never)
  ctxMgmt.provide('pluginManager', {} as never)
  const snapMgmt = await readPluginInventory(ctxMgmt)
  emit(cid, 2, 'management_available', { snapMgmt })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_failed_diagnostics'
  const ctxErr = new Context()
  const errObj = new Error('native preparation unavailable')
  ctxErr.provide('loader', {
    entries: () => [
      makeEntry('e-f1', 'fail-err', false, false, undefined, 3, errObj),
    ].values(),
  } as never)
  const snapErr = await readPluginInventory(ctxErr)
  emit(cid, 1, 'failed_error_diagnostic', { snapErr })

  const ctxObj = new Context()
  const stackObj = { stack: 'plugin startup failure', toString: () => 'custom failure text' }
  ctxObj.provide('loader', {
    entries: () => [
      makeEntry('e-f2', 'fail-obj', false, false, undefined, 3, stackObj),
    ].values(),
  } as never)
  const snapObj = await readPluginInventory(ctxObj)
  emit(cid, 2, 'failed_object_diagnostic', { snapObj })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_presets_and_gateway'
  const ctx = new Context()
  ctx.baseUrl = 'file:///profile/entry.mjs'
  ctx.provide('loader', {
    entries: () => [makeEntry('e-a', 'pkg-a', false, false, undefined, 2)].values(),
  } as never)
  ctx.provide('pluginPackages', {
    metaOf: (name: string) => name === 'pkg-alpha' ? { title: { en: 'Alpha' } } : undefined,
  } as never)
  ctx.provide('agentPresets', {
    compositionInventory: async () => [
      {
        id: 'standard',
        name: 'Standard',
        isDefault: true,
        rows: [
          { entryId: 'alpha', moduleName: 'pkg-alpha', enabled: true, fiberState: 2 },
          { entryId: null, moduleName: 'pkg-file', enabled: 'conditional', condition: 'x' },
        ],
      },
      { id: 'damaged', isDefault: false, broken: 'missing file', rows: [] },
    ],
  } as never)
  await ctx.plugin(PluginInventoryGateway)
  const gw = ctx.get('pluginInventory') as PluginInventoryGateway
  const snap = await gw.list()
  emit(cid, 1, 'preset_composition_projection', { snap })
  emit(cid, 2, 'gateway_remote_descriptor', {
    inject: PluginInventoryGateway.inject,
    serviceKey: gw.typertRemote.serviceKey,
    namespace: gw.typertRemote.namespace,
    methods: remoteMethods(gw),
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  console.log('ALL_SPEC_PASS|3')
}

await main()
