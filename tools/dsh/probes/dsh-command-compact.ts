import { Context } from './rc/vendor/cordis/src/index.ts'
import { ManualCompactionError } from './rc/packages/compaction/compaction/src/index.ts'
import * as Compact from './rc/packages/compaction/command-compact/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function makeHarness(compactImpl: (agent: any, signal: AbortSignal, cmdId: any) => Promise<any>): {
  ctx: any
  slot: { cmd: any }
  order: string[]
  fiber: any
} {
  const ctx = new Context() as any
  const order: string[] = []
  const slot: { cmd: any } = { cmd: undefined }
  ctx.provide('commands', {
    register(def: any) {
      slot.cmd = def
      return () => { order.push('unregistered') }
    },
  })
  ctx.provide('compaction', {
    compactNow: compactImpl,
  })
  const fiber = ctx.plugin({ apply: Compact.apply, inject: Compact.inject })
  return { ctx, slot, order, fiber }
}

function makeInv(rawInput: string, cmdId: string, signal: AbortSignal): any {
  return { rawInput, commandId: cmdId, agent: { id: 'agent-1' }, signal }
}

async function case1(): Promise<void> {
  const id = 'case_1_meta_args_and_null_result'
  const h = makeHarness(async () => null)
  await h.fiber.await()
  const badArg = await h.slot.cmd.handler(makeInv('  extra  ', 'c1', new AbortController().signal))
  const emptyRes = await h.slot.cmd.handler(makeInv('   ', 'c2', new AbortController().signal))
  emit(id, 1, 'meta_and_arg_rejection', {
    plugin_name: Compact.name,
    inject: Compact.inject,
    cmd_name: h.slot.cmd.name,
    def_id: h.slot.cmd.definitionId,
    bad_arg: badArg,
  })
  emit(id, 2, 'null_result', {
    empty_res: emptyRes,
  })
  await h.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_success_accounting'
  let seenCmdId = ''
  const h = makeHarness(async (_ag, _sig, cid) => {
    seenCmdId = cid
    return { shadowedSeqs: [1, 2, 3], shadowedTokenCount: 420, summarySeq: 9 }
  })
  await h.fiber.await()
  const res = await h.slot.cmd.handler(makeInv('', 'cmd-42', new AbortController().signal))
  emit(id, 1, 'success_result', {
    seen_cmd_id: seenCmdId,
    res,
  })
  const res2 = await h.slot.cmd.handler(makeInv('', 'cmd-43', new AbortController().signal))
  emit(id, 2, 'second_success', {
    kind: res2.kind,
    seq: res2.sourceEventSeq,
  })
  await h.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_error_mapping_and_rethrow'
  const codes = ['busy', 'cancelled', 'changed', 'summary', 'commit', 'persistence'] as const
  const mapped: Record<string, unknown> = {}
  for (const code of codes) {
    const h = makeHarness(async () => { throw new ManualCompactionError(code, 'detail') })
    await h.fiber.await()
    mapped[code] = await h.slot.cmd.handler(makeInv('', `c-${code}`, new AbortController().signal))
    await h.fiber.dispose()
  }
  emit(id, 1, 'all_six_codes', { mapped })

  const ab = new AbortController()
  ab.abort()
  const hAb = makeHarness(async () => { throw new Error('underlying abort') })
  await hAb.fiber.await()
  const abRes = await hAb.slot.cmd.handler(makeInv('', 'c-ab', ab.signal))
  await hAb.fiber.dispose()

  const hUnk = makeHarness(async () => { throw new Error('boom unexpected') })
  await hUnk.fiber.await()
  let rethrown = ''
  try {
    await hUnk.slot.cmd.handler(makeInv('', 'c-unk', new AbortController().signal))
  } catch (e: unknown) {
    rethrown = e instanceof Error ? e.message : String(e)
  }
  await hUnk.fiber.dispose()
  emit(id, 2, 'abort_and_unexpected', {
    ab_res: abRes,
    rethrown,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_lifo_dispose_and_drain'
  let resolveOp!: (v: unknown) => void
  const opPromise = new Promise((r) => { resolveOp = r })
  const order: string[] = []
  const ctx = new Context() as any
  let cmd: any = undefined
  ctx.provide('commands', {
    register(def: any) {
      cmd = def
      return () => { order.push('unregistered') }
    },
  })
  ctx.provide('compaction', {
    compactNow: () => opPromise,
  })
  const fiber = ctx.plugin({ apply: Compact.apply, inject: Compact.inject })
  await fiber.await()
  const inFlight = cmd.handler(makeInv('', 'c-drain', new AbortController().signal))
  let disposed = false
  const dispPromise = fiber.dispose().then(() => { disposed = true; order.push('disposed') })
  await Promise.resolve()
  await Promise.resolve()
  emit(id, 1, 'before_inflight_resolves', {
    unregistered_first: order[0] === 'unregistered',
    disposed_yet: disposed,
  })
  resolveOp(null)
  await inFlight
  await dispPromise
  emit(id, 2, 'after_inflight_resolves', {
    disposed,
    order,
  })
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
