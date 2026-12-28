// Upstream TS behavioral probe for PLAN-155 (`@deepseek-ai/dsh-tool-call-timeout-policy`).
import { Context } from '@deepseek-ai/cordis'
import { deadline } from '@deepseek-ai/dsh-timeout'
import * as timeoutPolicy from '@deepseek-ai/dsh-tool-call-timeout-policy'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function setup(toolMap: Record<string, { timeoutMs?: number }>) {
  const ctx = new Context()
  ctx.provide('tools', {
    get(name: string) {
      return Object.hasOwn(toolMap, name) ? toolMap[name] : undefined
    },
  } as never)
  const fiber = await ctx.plugin(timeoutPolicy)
  return { ctx, fiber }
}

async function case1(): Promise<void> {
  const cid = 'case_1_metadata_and_passthrough'
  const { ctx, fiber } = await setup({ fast: { timeoutMs: 5000 } })
  const up1 = new AbortController().signal
  const exec1 = { callId: 'c1', name: 'unbudgeted', arguments: {}, signal: up1 }
  let seen1: AbortSignal | undefined
  const r1 = await (ctx as unknown as {
    waterfall(ev: string, exec: typeof exec1, next: () => Promise<unknown>): Promise<unknown>
  }).waterfall('tools/execute', exec1, async () => {
    seen1 = exec1.signal
    return { content: [{ type: 'text', text: 'ok' }], isError: false }
  })
  emit(cid, 1, 'meta_and_no_budget', {
    name: timeoutPolicy.name,
    inject: [...timeoutPolicy.inject],
    code: timeoutPolicy.TOOL_TIMEOUT,
    sameSignal: seen1 === up1,
    result: r1,
  })

  const up2 = new AbortController().signal
  const exec2 = { callId: 'c2', name: 'fast', arguments: {}, signal: up2 }
  let seen2: AbortSignal | undefined
  const r2 = await (ctx as unknown as {
    waterfall(ev: string, exec: typeof exec2, next: () => Promise<unknown>): Promise<unknown>
  }).waterfall('tools/execute', exec2, async () => {
    seen2 = exec2.signal
    return { content: [{ type: 'text', text: 'fast-ok' }], isError: false }
  })
  emit(cid, 2, 'fast_budgeted_restores_signal', {
    wrappedInside: seen2 !== up2,
    restoredAfter: exec2.signal === up2,
    result: r2,
  })
  await fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_timeout_wins_and_rejection_restore'
  const { ctx, fiber } = await setup({ slow: { timeoutMs: 10 }, boom: { timeoutMs: 5000 } })
  const up = new AbortController()
  const exec = { callId: 'c1', name: 'slow', arguments: {}, signal: up.signal }
  const r1 = await (ctx as unknown as {
    waterfall(ev: string, exec: typeof exec, next: () => Promise<unknown>): Promise<unknown>
  }).waterfall('tools/execute', exec, () => new Promise((resolve) => {
    if (exec.signal.aborted) {
      resolve({ content: [{ type: 'text', text: 'stopped' }], isError: false })
      return
    }
    exec.signal.addEventListener('abort', () => {
      resolve({ content: [{ type: 'text', text: 'stopped' }], isError: false })
    }, { once: true })
  }))
  emit(cid, 1, 'deadline_timeout_replaced', {
    restoredAfter: exec.signal === up.signal,
    result: r1,
  })

  const up2 = new AbortController().signal
  const exec2 = { callId: 'c2', name: 'boom', arguments: {}, signal: up2 }
  let errMsg = ''
  try {
    await (ctx as unknown as {
      waterfall(ev: string, exec: typeof exec2, next: () => Promise<unknown>): Promise<unknown>
    }).waterfall('tools/execute', exec2, async () => {
      throw new Error('tool boom')
    })
  } catch (e) {
    errMsg = (e as Error).message
  }
  emit(cid, 2, 'reject_restores_signal', {
    errMsg,
    restoredAfter: exec2.signal === up2,
  })
  await fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_outer_deadline_and_disposal'
  const { ctx, fiber } = await setup({ probe: { timeoutMs: 5000 } })
  const outer = deadline(new AbortController().signal, 10, 'OUTER_TIMEOUT')
  const exec1 = { callId: 'c1', name: 'probe', arguments: {}, signal: outer.signal }
  const r1 = await (ctx as unknown as {
    waterfall(ev: string, exec: typeof exec1, next: () => Promise<unknown>): Promise<unknown>
  }).waterfall('tools/execute', exec1, () => new Promise((resolve) => {
    const done = { content: [{ type: 'text', text: 'outer-cancelled' }], isError: false }
    if (exec1.signal.aborted) { resolve(done); return }
    exec1.signal.addEventListener('abort', () => { resolve(done) }, { once: true })
  }))
  outer[Symbol.dispose]()
  emit(cid, 1, 'outer_deadline_not_rewritten', {
    result: r1,
  })

  await fiber.dispose()
  const up2 = new AbortController().signal
  const exec2 = { callId: 'c2', name: 'probe', arguments: {}, signal: up2 }
  let seenAfterDispose: AbortSignal | undefined
  await (ctx as unknown as {
    waterfall(ev: string, exec: typeof exec2, next: () => Promise<unknown>): Promise<unknown>
  }).waterfall('tools/execute', exec2, async () => {
    seenAfterDispose = exec2.signal
    return { content: [{ type: 'text', text: 'after-dispose' }], isError: false }
  })
  emit(cid, 2, 'dispose_removes_listener', {
    sameSignalAfterDispose: seenAfterDispose === up2,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  console.log('ALL_SPEC_PASS|3')
}

main().catch((err) => { console.error(err); process.exit(1) })
