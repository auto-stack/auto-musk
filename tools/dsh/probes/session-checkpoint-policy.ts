import { Context, Service } from '@deepseek-ai/cordis'
import { TOOL_ABORTED_BEFORE_DISPATCH } from '@deepseek-ai/dsh-tools'
import * as cp from '@deepseek-ai/dsh-session-checkpoint-policy'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

function makeFakeSessions(ctx: Context, log: string[], onFlush: (sess: { id: string }) => Promise<void>, known: Record<string, { id: string }>) {
  class FakeLlm extends Service {
    constructor(c0: Context) { super(c0, 'llm') }
  }
  class FakePersistence extends Service {
    constructor(c0: Context) { super(c0, 'sessionPersistence') }
  }
  class FakeTools extends Service {
    constructor(c0: Context) { super(c0, 'tools') }
  }
  class FakeSessions extends Service {
    constructor(c0: Context) { super(c0, 'sessions') }
    get(id: string) { return known[id] }
    flush(sess: { id: string }) {
      log.push(`flush:${sess.id}`)
      return onFlush(sess)
    }
  }
  const f1 = ctx.plugin(FakeLlm)
  const f2 = ctx.plugin(FakePersistence)
  const f3 = ctx.plugin(FakeTools)
  const f4 = ctx.plugin(FakeSessions)
  return {
    async await() {
      await f1.await()
      await f2.await()
      await f3.await()
      await f4.await()
    },
  }
}

function oneChunkStream(label: string, log: string[]): AsyncIterable<{ text: string }> {
  return {
    [Symbol.asyncIterator]() {
      let sent = false
      return {
        [Symbol.asyncIterator]() { return this },
        async next() {
          if (sent) return { value: undefined, done: true }
          sent = true
          log.push(`chunk:${label}`)
          return { value: { text: label }, done: false }
        },
      }
    },
  }
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_meta_and_stream_passthrough'
  trace(c, 1, 'plugin_meta', {
    name: cp.name,
    inject: [...cp.inject],
    applyType: typeof cp.apply,
  })

  const ctx = new Context()
  const log: string[] = []
  const sf = makeFakeSessions(ctx, log, async () => {}, { live: { id: 'live' } })
  await sf.await()
  const pf = ctx.plugin(cp)
  await pf.await()

  const s1 = ctx.waterfall('llm/stream' as never, {} as never, (() => {
    log.push('next:no-sid')
    return oneChunkStream('no-sid', log)
  }) as never) as AsyncIterable<{ text: string }>
  const got1: string[] = []
  for await (const ch of s1) got1.push(ch.text)

  const s2 = ctx.waterfall('llm/stream' as never, { sessionId: 'detached' } as never, (() => {
    log.push('next:detached')
    return oneChunkStream('detached', log)
  }) as never) as AsyncIterable<{ text: string }>
  const got2: string[] = []
  for await (const ch of s2) got2.push(ch.text)

  trace(c, 2, 'stream_passthrough', { got1, got2, log })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_stream_checkpoint_and_fail_closed'
  const ctx = new Context()
  const log: string[] = []
  const gate = Promise.withResolvers<undefined>()
  let failFlush = false
  const sf = makeFakeSessions(ctx, log, async () => {
    if (failFlush) throw new Error('disk full')
    await gate.promise
    log.push('flush:done')
  }, { live: { id: 'live' } })
  await sf.await()
  const pf = ctx.plugin(cp)
  await pf.await()

  const s1 = ctx.waterfall('llm/stream' as never, { sessionId: 'live' } as never, (() => {
    log.push('next:live')
    return oneChunkStream('ok', log)
  }) as never) as AsyncIterable<{ text: string }>
  const it1 = s1[Symbol.asyncIterator]()
  const pFirst = it1.next()
  await new Promise(r => setImmediate(r))
  const logBeforeRelease = [...log]
  gate.resolve(undefined)
  const firstVal = await pFirst
  const secondVal = await it1.next()
  trace(c, 1, 'stream_waits_for_flush', {
    logBeforeRelease,
    logAfter: [...log],
    firstText: firstVal.value?.text ?? null,
    secondDone: secondVal.done === true,
  })

  failFlush = true
  let nextCalled = false
  let errMsg = ''
  const s2 = ctx.waterfall('llm/stream' as never, { sessionId: 'live' } as never, (() => {
    nextCalled = true
    return oneChunkStream('never', log)
  }) as never) as AsyncIterable<{ text: string }>
  try {
    await s2[Symbol.asyncIterator]().next()
  } catch (err) {
    errMsg = err instanceof Error ? err.message : String(err)
  }
  trace(c, 2, 'stream_flush_reject_fail_closed', {
    nextCalled,
    errMsg,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_tool_execute_checkpoint_nested_and_abort'
  const ctx = new Context()
  const log: string[] = []
  let acToAbort: AbortController | undefined
  const sf = makeFakeSessions(ctx, log, async () => {
    if (acToAbort) acToAbort.abort(new Error('cancel'))
    log.push('flush:done')
  }, { live: { id: 'live' } })
  await sf.await()
  const pf = ctx.plugin(cp)
  await pf.await()

  const ac1 = new AbortController()
  const rTop = await ctx.waterfall(
    'tools/execute' as never,
    { agent: { session: { id: 's1' } }, signal: ac1.signal } as never,
    (async () => { log.push('tool:top'); return { content: [{ type: 'text', text: 'ok' }], isError: false } }) as never,
  )
  const rNested = await ctx.waterfall(
    'tools/execute' as never,
    { agent: { session: { id: 's1' } }, parent: { id: 'outer' }, signal: ac1.signal } as never,
    (async () => { log.push('tool:nested'); return { content: [{ type: 'text', text: 'nested' }], isError: false } }) as never,
  )
  const rAgentless = await ctx.waterfall(
    'tools/execute' as never,
    { signal: ac1.signal } as never,
    (async () => { log.push('tool:agentless'); return { content: [{ type: 'text', text: 'al' }], isError: false } }) as never,
  )
  trace(c, 1, 'tool_top_nested_agentless', {
    log: [...log],
    topIsError: (rTop as { isError: boolean }).isError,
    nestedIsError: (rNested as { isError: boolean }).isError,
    agentlessIsError: (rAgentless as { isError: boolean }).isError,
  })

  const ac2 = new AbortController()
  acToAbort = ac2
  let abortedNextCalled = false
  const rAbort = await ctx.waterfall(
    'tools/execute' as never,
    { agent: { session: { id: 's2' } }, signal: ac2.signal } as never,
    (async () => { abortedNextCalled = true; return { content: [], isError: false } }) as never,
  ) as { isError: boolean; content: Array<{ type: string; text: string }>; error?: { message: string; info?: { name: string; code: string } } }
  trace(c, 2, 'tool_abort_during_flush', {
    abortedNextCalled,
    rAbort,
    codeMatches: rAbort.error?.info?.code === TOOL_ABORTED_BEFORE_DISPATCH,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_pre_step_tool_rejection_and_dispose'
  const ctx = new Context()
  const log: string[] = []
  let shouldFail = true
  const sf = makeFakeSessions(ctx, log, async () => {
    if (shouldFail) throw new Error('persist boom')
    log.push('flush:done')
  }, { live: { id: 'live' } })
  await sf.await()
  const pf = ctx.plugin(cp)
  await pf.await()

  let toolNextCalled = false
  let toolErr = ''
  try {
    await ctx.waterfall(
      'tools/execute' as never,
      { agent: { session: { id: 's3' } }, signal: new AbortController().signal } as never,
      (async () => { toolNextCalled = true; return { content: [], isError: false } }) as never,
    )
  } catch (err) {
    toolErr = err instanceof Error ? err.message : String(err)
  }
  shouldFail = false
  const preRes = await ctx.waterfall(
    'agent/pre-step' as never,
    { agent: { session: { id: 's4' } } } as never,
    (async () => { log.push('next:pre-step'); return { kind: 'continue' } }) as never,
  )
  trace(c, 1, 'tool_reject_and_pre_step_flush', {
    toolNextCalled,
    toolErr,
    preRes,
    log: [...log],
  })

  await pf.dispose()
  const logAfterDisp: string[] = []
  const preAfter = await ctx.waterfall(
    'agent/pre-step' as never,
    { agent: { session: { id: 's5' } } } as never,
    (async () => { logAfterDisp.push('next:after-disp'); return { kind: 'continue' } }) as never,
  )
  const toolAfter = await ctx.waterfall(
    'tools/execute' as never,
    { agent: { session: { id: 's5' } }, signal: new AbortController().signal } as never,
    (async () => { logAfterDisp.push('tool:after-disp'); return { content: [], isError: false } }) as never,
  )
  const streamAfter = ctx.waterfall('llm/stream' as never, { sessionId: 'live' } as never, (() => {
    logAfterDisp.push('stream:after-disp')
    return oneChunkStream('raw', logAfterDisp)
  }) as never) as AsyncIterable<{ text: string }>
  const gotAfter: string[] = []
  for await (const ch of streamAfter) gotAfter.push(ch.text)
  trace(c, 2, 'dispose_removes_all_wrappers', {
    flushCountDelta: log.filter(x => x === 'flush:s5').length,
    logAfterDisp,
    preAfter,
    toolAfterIsError: (toolAfter as { isError: boolean }).isError,
    gotAfter,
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
