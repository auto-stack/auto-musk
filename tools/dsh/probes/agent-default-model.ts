import { Context, Service } from '@deepseek-ai/cordis'
import { ReasoningEffortId } from '@deepseek-ai/dsh-llm'
import DefaultModel, { AgentDefaultModelConfig } from '@deepseek-ai/dsh-agent-default-model'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

function makeVolatile<T>(init: T) {
  let cur = init
  return {
    get: () => cur,
    set: (v: T) => { cur = v },
  }
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_schema_and_volatile_current_selection'
  const cfgSchema = AgentDefaultModelConfig.Config as unknown as {
    dict: Record<string, { meta: { required?: boolean; volatile?: boolean } }>
  }
  trace(c, 1, 'config_schema_meta', {
    providerReq: cfgSchema.dict.provider?.meta?.required === true,
    providerVol: cfgSchema.dict.provider?.meta?.volatile === true,
    modelReq: cfgSchema.dict.model?.meta?.required === true,
    modelVol: cfgSchema.dict.model?.meta?.volatile === true,
    reReq: cfgSchema.dict.reasoningEffort?.meta?.required === true,
    reVol: cfgSchema.dict.reasoningEffort?.meta?.volatile === true,
  })

  const ctx = new Context()
  const vp = makeVolatile('p')
  const vm = makeVolatile('m')
  const vr = makeVolatile<string | undefined>(undefined)
  const svc = new DefaultModel(ctx, { provider: vp as never, model: vm as never, reasoningEffort: vr as never })
  const s1 = svc.currentSelection()
  const hasRe1 = 'reasoningEffort' in s1
  vp.set('q')
  vm.set('n')
  vr.set('high')
  const s2 = svc.currentSelection()
  ;(s2 as { model: string }).model = 'tampered'
  const s2Again = svc.currentSelection()
  vr.set(undefined)
  const s3 = svc.currentSelection()
  trace(c, 2, 'volatile_reads_and_detach', {
    s1,
    hasRe1,
    s2ModelAfterTamper: s2Again.model,
    s2Re: s2Again.reasoningEffort,
    s3,
    hasRe3: 'reasoningEffort' in s3,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_standalone_save_noop'
  const ctx = new Context()
  const vp = makeVolatile('p')
  const vm = makeVolatile('m')
  const vr = makeVolatile<string | undefined>(undefined)
  const svc = new DefaultModel(ctx, { provider: vp as never, model: vm as never, reasoningEffort: vr as never })
  const ret1 = await svc.saveSelection({ provider: 'x', model: 'y' })
  trace(c, 1, 'no_entry_noop', {
    retUndef: ret1 === undefined,
    current: svc.currentSelection(),
  })

  // Set fiber.entry without configEditor.
  ;(ctx.fiber as { entry?: unknown }).entry = { id: 'e1' }
  const ret2 = await svc.saveSelection({ provider: 'x2', model: 'y2' })
  trace(c, 2, 'no_editor_noop', {
    retUndef: ret2 === undefined,
    current: svc.currentSelection(),
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_persist_and_clear_reasoning_effort'
  const ctx = new Context()
  const configured: Array<{ auto?: boolean; sameFiber: boolean }> = []
  let disposed = 0
  class FakeSettings extends Service {
    constructor(c0: Context) { super(c0, 'settings') }
    configure(pres: { auto?: boolean }, fiber: unknown) {
      configured.push({ auto: pres.auto, sameFiber: fiber === ctx.fiber })
      return () => { disposed += 1 }
    }
  }
  const edits: Array<Record<string, unknown>> = []
  const vp = makeVolatile('init')
  const vm = makeVolatile('m0')
  const vr = makeVolatile<string | undefined>(undefined)
  class FakeEditor extends Service {
    constructor(c0: Context) { super(c0, 'configEditor') }
    async edit(entry: unknown, change: (cur: unknown) => Record<string, unknown>) {
      const next = change({})
      edits.push({ entryId: (entry as { id: string }).id, next })
      vp.set(next.provider as string)
      vm.set(next.model as string)
      vr.set(next.reasoningEffort as string | undefined)
    }
  }
  const sFib = ctx.plugin(FakeSettings)
  const eFib = ctx.plugin(FakeEditor)
  await sFib.await()
  await eFib.await()
  ;(ctx.fiber as { entry?: unknown }).entry = { id: 'entry-1' }
  const svc = new DefaultModel(ctx, { provider: vp as never, model: vm as never, reasoningEffort: vr as never })
  await new Promise(r => setImmediate(r))
  trace(c, 1, 'settings_configure_auto_false', {
    configured,
  })

  await svc.saveSelection({ provider: 'test', model: 'next', reasoningEffort: ReasoningEffortId('high') })
  const proxied = ctx.get('agentDefaultModel')!
  const afterSet = proxied.currentSelection()
  await proxied.saveSelection({ provider: 'test', model: 'final' })
  const afterClear = proxied.currentSelection()
  await sFib.dispose()
  await ctx.fiber.dispose()
  trace(c, 2, 'persist_and_clear', {
    edits,
    afterSet,
    afterClear,
    hasReAfterClear: 'reasoningEffort' in afterClear,
    disposedCount: disposed,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_serialized_saves_mutation_and_rejection_isolation'
  const ctx = new Context()
  const vp = makeVolatile('test')
  const vm = makeVolatile('start')
  const vr = makeVolatile<string | undefined>(undefined)
  const calls: string[] = []
  const savedConfigs: Array<Record<string, unknown>> = []
  const entered = Promise.withResolvers<undefined>()
  const release = Promise.withResolvers<undefined>()
  let callNum = 0
  class FakeEditor extends Service {
    constructor(c0: Context) { super(c0, 'configEditor') }
    async edit(_entry: unknown, change: (cur: unknown) => Record<string, unknown>) {
      callNum += 1
      if (callNum === 1) {
        calls.push('rejected')
        entered.resolve(undefined)
        await release.promise
        throw new Error('read-only document')
      }
      calls.push('saved')
      const next = change({})
      savedConfigs.push(next)
      vp.set(next.provider as string)
      vm.set(next.model as string)
      vr.set(next.reasoningEffort as string | undefined)
    }
  }
  const eFib = ctx.plugin(FakeEditor)
  await eFib.await()
  ;(ctx.fiber as { entry?: unknown }).entry = { id: 'entry-2' }
  const svc = new DefaultModel(ctx, { provider: vp as never, model: vm as never, reasoningEffort: vr as never })

  const p1 = svc.saveSelection({ provider: 'test', model: 'rejected' })
  const lastSel = { provider: 'test', model: 'final' }
  const p2 = svc.saveSelection(lastSel)
  lastSel.model = 'mutated'
  await entered.promise
  const callsBeforeRelease = [...calls]
  release.resolve(undefined)
  let errMsg = ''
  try {
    await p1
  } catch (err) {
    errMsg = err instanceof Error ? err.message : String(err)
  }
  await p2
  trace(c, 1, 'serialized_and_isolation', {
    callsBeforeRelease,
    callsAfter: calls,
    errMsg,
    savedConfigs,
    current: svc.currentSelection(),
  })

  // Sync throw from editor.edit still rejects its caller and allows next save.
  let syncMode = true
  ;(ctx.get('configEditor') as { edit: (e: unknown, ch: (cur: unknown) => Record<string, unknown>) => Promise<void> }).edit = (_e, ch) => {
    if (syncMode) {
      syncMode = false
      throw new Error('sync boom')
    }
    const next = ch({})
    vp.set(next.provider as string)
    vm.set(next.model as string)
    return Promise.resolve()
  }
  const p3 = svc.saveSelection({ provider: 'p3', model: 'm3' })
  const p4 = svc.saveSelection({ provider: 'p4', model: 'm4' })
  let syncErr = ''
  try {
    await p3
  } catch (err) {
    syncErr = err instanceof Error ? err.message : String(err)
  }
  await p4
  trace(c, 2, 'sync_throw_isolation', {
    syncErr,
    current: svc.currentSelection(),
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
