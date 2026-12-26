import { Context } from './rc/vendor/cordis/src/index.ts'
import { EntryGroup } from './rc/vendor/loader/src/index.ts'
import AgentPreset from './rc/packages/preset/agent-preset/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function makePresetCfg(id: string, name: string, order: number) {
  return { id, name, order, plugins: [] as unknown[] }
}

async function case1(): Promise<void> {
  const id = 'case_1_static_metadata_and_entry_group'
  emit(id, 1, 'static_meta', {
    inject: AgentPreset.inject,
    entry_group: AgentPreset[EntryGroup.key],
  })
  const valid = AgentPreset.Config['~standard'].validate(makePresetCfg('std', 'Standard', 1)) as any
  const badId = AgentPreset.Config['~standard'].validate({ plugins: [] } as any) as any
  const badPlugins = AgentPreset.Config['~standard'].validate({ id: 'x' } as any) as any
  emit(id, 2, 'config_validation', {
    valid_ok: !valid.issues,
    missing_id_rejected: Boolean(badId.issues),
    missing_plugins_rejected: Boolean(badPlugins.issues),
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_mount_registers_preset_and_disposes'
  const ctx = new Context() as any
  const registered: any[] = []
  const disposed: string[] = []
  ctx.provide('agentPresets', {
    async register(cfg: any) {
      registered.push(cfg)
      return () => { disposed.push(cfg.id) }
    },
  })
  const fib = ctx.plugin(AgentPreset, makePresetCfg('minimal', 'Minimal', 10))
  await fib.await()
  emit(id, 1, 'mounted', {
    registered_count: registered.length,
    registered_id: registered[0]?.id ?? '',
    disposed_count: disposed.length,
  })
  await fib.dispose()
  emit(id, 2, 'disposed', {
    disposed,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_register_rejection_fails_fiber'
  const ctx = new Context() as any
  ctx.provide('agentPresets', {
    async register() {
      throw new Error('preset conflict')
    },
  })
  const fib = ctx.plugin(AgentPreset, makePresetCfg('dup', 'Dup', 2))
  let rejected = false
  let message = ''
  try {
    await fib.await()
  } catch (e: unknown) {
    rejected = true
    message = e instanceof Error ? e.message : String(e)
  }
  emit(id, 1, 'register_rejected', { rejected, message })
  await fib.dispose()
  emit(id, 2, 'cleanup_ok', { disposed_after_reject: true })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_multiple_presets_independent_lifecycle'
  const ctx = new Context() as any
  const registered: any[] = []
  const disposed: string[] = []
  ctx.provide('agentPresets', {
    async register(cfg: any) {
      registered.push(cfg)
      return () => { disposed.push(cfg.id) }
    },
  })
  const fib1 = ctx.plugin(AgentPreset, makePresetCfg('p1', 'One', 1))
  await fib1.await()
  const fib2 = ctx.plugin(AgentPreset, makePresetCfg('p2', 'Two', 2))
  await fib2.await()
  await fib1.dispose()
  emit(id, 1, 'first_disposed', {
    registered_count: registered.length,
    disposed_after_first: [...disposed],
  })
  await fib2.dispose()
  emit(id, 2, 'second_disposed', {
    disposed_after_second: [...disposed],
  })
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

void main()
