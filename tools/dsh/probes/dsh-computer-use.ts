import { Context } from './rc/vendor/cordis/src/index.ts'
import ComputerUseRegistry from './rc/packages/computer-use/computer-use/src/index.ts'
import { ComputerUseProviderName } from './rc/packages/computer-use/computer-use/src/brand.ts'

const MCP = ComputerUseProviderName('cua-driver-mcp')
const NATIVE = ComputerUseProviderName('cua-driver-native')

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function errMsg(fn: () => unknown): string {
  try {
    fn()
    return ''
  } catch (e: unknown) {
    return e instanceof Error ? e.message : String(e)
  }
}

async function case1(): Promise<void> {
  const id = 'case_1_brand_and_initial_state'
  const ctx = new Context()
  try {
    await ctx.plugin(ComputerUseRegistry)
    emit(id, 1, 'brand_identity', {
      mcp: MCP,
      native: NATIVE,
    })
    emit(id, 2, 'initial_service_state', {
      installed: ctx.computerUse !== undefined,
      initial_provider: ctx.computerUse.providerName ?? null,
    })
  } finally {
    await ctx.fiber.dispose()
  }
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_exclusive_registration_and_conflict'
  const ctx = new Context()
  try {
    await ctx.plugin(ComputerUseRegistry)
    const dispose = ctx.computerUse.register(MCP)
    emit(id, 1, 'register_first', {
      provider: ctx.computerUse.providerName ?? null,
    })
    const dupMsg = errMsg(() => ctx.computerUse.register(MCP))
    const otherMsg = errMsg(() => ctx.computerUse.register(NATIVE))
    emit(id, 2, 'reject_conflicts', {
      dup_already: dupMsg.includes('already registered'),
      dup_names_current: dupMsg.includes('cua-driver-mcp'),
      other_names_current: otherMsg.includes('cua-driver-mcp'),
      still_provider: ctx.computerUse.providerName ?? null,
    })
    await dispose()
  } finally {
    await ctx.fiber.dispose()
  }
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_disposal_idempotence_and_reregister'
  const ctx = new Context()
  try {
    await ctx.plugin(ComputerUseRegistry)
    const disposeMcp = ctx.computerUse.register(MCP)
    await disposeMcp()
    const afterFirst = ctx.computerUse.providerName ?? null
    let disposeNative: (() => Promise<void>) | undefined
    const reregErr = errMsg(() => { disposeNative = ctx.computerUse.register(NATIVE) })
    emit(id, 1, 'dispose_and_reregister', {
      after_first_dispose: afterFirst,
      after_reregister: ctx.computerUse.providerName ?? null,
      reregister_err: reregErr !== '',
    })
    await disposeMcp()
    const afterStale = ctx.computerUse.providerName ?? null
    if (disposeNative !== undefined) await disposeNative()
    emit(id, 2, 'stale_dispose_idempotent', {
      after_stale_dispose: afterStale,
      after_native_dispose: ctx.computerUse.providerName ?? null,
    })
  } finally {
    await ctx.fiber.dispose()
  }
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_plugin_unload_releases_slot'
  const ctx = new Context()
  try {
    await ctx.plugin(ComputerUseRegistry)
    const provider = ctx.plugin({
      name: 'test-computer-use-provider',
      inject: ['computerUse'],
      apply(inner: Context) {
        inner.computerUse.register(MCP)
      },
    })
    await provider
    emit(id, 1, 'child_plugin_registered', {
      provider: ctx.computerUse.providerName ?? null,
    })
    await provider.dispose()
    const afterUnload = ctx.computerUse.providerName ?? null
    const reregErr = errMsg(() => ctx.computerUse.register(NATIVE))
    emit(id, 2, 'after_unload_reregister', {
      after_unload: afterUnload,
      reregistered: ctx.computerUse.providerName ?? null,
      reregister_err: reregErr !== '',
    })
  } finally {
    await ctx.fiber.dispose()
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
