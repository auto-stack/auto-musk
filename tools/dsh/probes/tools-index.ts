import { Context } from '@deepseek-ai/cordis'
import { ToolCallId } from '@deepseek-ai/dsh-llm'
import { createScope } from '@deepseek-ai/dsh-scope'
import { Session, SessionId } from '@deepseek-ai/dsh-session'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolsService, {
  RUN_CODE_NAME,
  ToolRuntime,
  type ToolDefinition,
  type ToolExecutor,
} from '@deepseek-ai/dsh-tools'
import { ToolExecutionPipeline, executeToolBatch, toolErrorMessage } from '@deepseek-ai/dsh-tools/pipeline'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

function captureErrMsg(fn: () => unknown): string {
  try {
    fn()
    return 'DID_NOT_THROW'
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

async function captureAsyncErr(p: Promise<unknown>): Promise<{ name: string; code: string | null; message: string }> {
  try {
    await p
    return { name: 'NONE', code: null, message: 'DID_NOT_THROW' }
  } catch (err) {
    const e = err as { name?: string; code?: string; message?: string }
    return {
      name: typeof e.name === 'string' ? e.name : 'Error',
      code: typeof e.code === 'string' ? e.code : null,
      message: typeof e.message === 'string' ? e.message : String(err),
    }
  }
}

function textTool(
  name: string,
  execFn: (args: unknown, exec: never) => unknown,
  opts: Partial<ToolDefinition> = {},
): ToolDefinition {
  return {
    name,
    description: `desc:${name}`,
    parameters: { type: 'object', properties: { v: { type: 'string' } }, additionalProperties: false },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value) }],
    },
    execute: execFn as never,
    ...opts,
  }
}

function makeNativeExecutor(ctx: Context, maxParallel = 2): ToolExecutor {
  const pipeline = new ToolExecutionPipeline(ctx)
  return {
    describe: tools => ({
      schemas: tools.map(t => ({
        name: t.name,
        description: t.description,
        parameters: t.parameters,
        ...(t.deferLoading === true ? { deferLoading: true } : {}),
      })),
    }),
    sections: [
      {
        name: 'executor:note',
        order: 100,
        text: defs => `tools=${defs.map(d => d.name).join(',')}`,
      },
    ],
    execute: input => executeToolBatch(input, pipeline, () => maxParallel),
  }
}

async function mountBase() {
  const ctx = new Context()
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolsService)
  const dispExec = ctx.tools.setExecutor(makeNativeExecutor(ctx))
  return { ctx, dispExec }
}

async function makeScope(ctx: Context, agentKey: never) {
  let scope!: ReturnType<typeof createScope>
  await ctx.plugin(Object.assign((inner: Context) => { scope = createScope(inner, agentKey) }, { inject: ['tools'] }))
  return scope
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_registry_scoping_restrictions_and_executor'
  const { ctx, dispExec } = await mountBase()
  const changes: number[] = []
  ctx.on('tools/change', () => { changes.push(changes.length + 1) })

  const badOutputErr = captureErrMsg(() => ctx.tools.register({ name: 'bad', description: '', parameters: { type: 'object' }, execute: async () => 'x' } as never))
  const badTimeoutErr = captureErrMsg(() => ctx.tools.register(textTool('bt', async () => 'x', { timeoutMs: 0 })))
  const reservedErr = captureErrMsg(() => ctx.tools.register(textTool(RUN_CODE_NAME, async () => 'x')))

  ctx.tools.register(textTool('alpha', async () => 'ga', { timeoutMs: 500, deferLoading: true }))
  ctx.tools.register(textTool('beta', async () => 'gb'))
  const dupGlobalErr = captureErrMsg(() => ctx.tools.register(textTool('alpha', async () => 'dup')))

  const agentKey = { id: SessionId('a1') } as never
  const scope = await makeScope(ctx, agentKey)
  const globalRestrictErr = captureErrMsg(() => ctx.tools.restrict({ deny: ['alpha'] }))
  const emptyRestrictErr = captureErrMsg(() => scope.ctx.tools.restrict({}))
  const runCodeRestrictErr = captureErrMsg(() => scope.ctx.tools.restrict({ deny: [RUN_CODE_NAME] }))
  const unknownRestrictErr = captureErrMsg(() => scope.ctx.tools.restrict({ deny: ['zeta', 'eta'] }))

  scope.ctx.tools.restrict({ deny: ['alpha'] })
  scope.ctx.tools.register(textTool('local_only', async () => 'lo'))
  const globalDefs = ctx.tools.definitions().map(d => d.name)
  const scopedDefs = scope.ctx.tools.definitions(agentKey).map(d => d.name)
  const globalSchemas = ctx.tools.schemas()

  trace(c, 1, 'register_restrict_and_schemas', {
    sameAlias: ToolRuntime === ToolsService,
    badOutputErr,
    badTimeoutErr,
    reservedErr,
    dupGlobalErr,
    globalRestrictErr,
    emptyRestrictErr,
    runCodeRestrictErr,
    unknownRestrictErr,
    globalDefs,
    scopedDefs,
    schemaKeys: globalSchemas.map(s => Object.keys(s).sort()),
    deferLoading: globalSchemas.map(s => s.deferLoading ?? false),
    changeCount: changes.length,
  })

  const assembled = await ctx.systemPrompt.assemble({ scope: agentKey })
  const noteSec = assembled.sections.find(s => s.name === 'executor:note')?.text ?? ''
  const dupExecErr = captureErrMsg(() => ctx.tools.setExecutor(makeNativeExecutor(ctx)))
  dispExec()
  const afterUnload = await captureAsyncErr(ctx.tools.execute({
    calls: [{ type: 'tool-call', id: ToolCallId('c0'), name: 'alpha', arguments: '{}' }],
    signal: new AbortController().signal,
  }))

  let condFlag = true
  const dispCond = ctx.tools.register(textTool('cond_t', async () => 'ok'), { when: async () => condFlag })
  const directExec = ctx.tools.executable('cond_t') !== undefined
  const ts1 = await ctx.tools.resolve({ agent: undefined, model: { provider: 't', model: 'm' }, signal: new AbortController().signal } as never)
  const ts1HasBefore = ts1.view(undefined).has('cond_t')
  dispCond()
  const ts1HasAfter = ts1.view(undefined).has('cond_t')
  ts1.dispose()
  const ts1HasDisposed = ts1.view(undefined).has('cond_t')

  trace(c, 2, 'executor_prompt_and_activation', {
    assembledTools: assembled.tools.map(t => t.name),
    noteSec,
    dupExecErr,
    afterUnloadCode: afterUnload.code,
    directExec,
    ts1HasBefore,
    ts1HasAfter,
    ts1HasDisposed,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_pipeline_prepare_guards_approval_and_post_execute'
  const { ctx } = await mountBase()
  const pipeline = new ToolExecutionPipeline(ctx)

  const order: string[] = []
  ctx.tools.register(textTool('guarded', async () => { order.push('body'); return 'ok' }))
  ctx.tools.guard(exec => exec.name === 'guarded' ? { reason: 'blocked by guard', info: { name: 'GuardErr', code: 'GUARD_DENY' } } : undefined)
  const guardPrep = await pipeline.prepare({
    callId: ToolCallId('g1'),
    name: 'guarded',
    arguments: {},
    signal: new AbortController().signal,
  })
  const guardFinal = guardPrep.kind === 'dispatch' ? null : await pipeline.complete(guardPrep.exec, guardPrep)

  const agentKey = { id: SessionId('a2') } as never
  const scope = await makeScope(ctx, agentKey)
  scope.ctx.tools.register(textTool('ask_me', async () => 'granted'))
  scope.ctx.on('tools/pre-execute', () => Promise.resolve({ kind: 'ask', reason: 'need ok' }))
  const askNoSvcPrep = await pipeline.prepare({
    callId: ToolCallId('a1'),
    name: 'ask_me',
    arguments: {},
    agent: agentKey,
    signal: new AbortController().signal,
  })
  const askNoSvcFinal = askNoSvcPrep.kind === 'dispatch' ? null : await pipeline.complete(askNoSvcPrep.exec, askNoSvcPrep)

  let nextOutcome = 'rejected'
  ctx.provide('approval', {
    request: async () => nextOutcome,
  } as never)
  const askRejPrep = await pipeline.prepare({
    callId: ToolCallId('a2'),
    name: 'ask_me',
    arguments: {},
    agent: agentKey,
    signal: new AbortController().signal,
  })
  const askRejFinal = askRejPrep.kind === 'dispatch' ? null : await pipeline.complete(askRejPrep.exec, askRejPrep)
  nextOutcome = 'allowed-once'
  const askOkPrep = await pipeline.prepare({
    callId: ToolCallId('a3'),
    name: 'ask_me',
    arguments: {},
    agent: agentKey,
    signal: new AbortController().signal,
  })

  trace(c, 1, 'guards_and_approval', {
    bodyRanOnGuard: order.length,
    guardPrepKind: guardPrep.kind,
    guardErrCode: guardFinal?.isError ? guardFinal.error.info?.code ?? null : null,
    guardErrMsg: guardFinal?.isError ? guardFinal.error.message : null,
    askNoSvcCode: askNoSvcFinal?.isError ? askNoSvcFinal.error.info?.code ?? null : null,
    askRejCode: askRejFinal?.isError ? askRejFinal.error.info?.code ?? null : null,
    askOkKind: askOkPrep.kind,
  })

  const postOrder: string[] = []
  ctx.tools.register(textTool('proj', async (_args, exec) => {
    (exec as unknown as { concludeTurn: () => void }).concludeTurn()
    return 'raw-val'
  }, {
    projectContent: (_exec, res) => {
      postOrder.push('project')
      return [{ type: 'text', text: `projected:${res.isError ? 'err' : String(res.value)}` }]
    },
    output: {
      schema: { type: 'string' },
      render: (_a, v) => [{ type: 'text', text: `rendered:${String(v)}` }],
      presentationMeta: (_a, v) => ({ len: String(v).length }),
    },
  }))

  let postMode = 'replace-val'
  ctx.on('tools/post-execute', (_exec, res, next) => {
    postOrder.push(`post:${res.content[0]?.type === 'text' ? res.content[0].text : ''}`)
    if (postMode === 'replace-val') return Promise.resolve({ kind: 'accept', value: 'new-val' })
    if (postMode === 'both') return Promise.resolve({ kind: 'accept', value: 'x', content: [{ type: 'text', text: 'y' }] })
    if (postMode === 'block') return Promise.resolve({ kind: 'block', feedback: [{ type: 'text', text: 'nope' }], info: { name: 'PolicyErr', code: 'BLOCKED' } })
    return next()
  })

  const runOnce = async (id: string) => {
    const p = await pipeline.prepare({ callId: ToolCallId(id), name: 'proj', arguments: {}, signal: new AbortController().signal })
    if (p.kind !== 'dispatch') return pipeline.complete(p.exec, p)
    const d = await pipeline.dispatch(p.exec)
    return pipeline.complete(p.exec, d)
  }
  const rVal = await runOnce('p1')
  postMode = 'both'
  const rBoth = await runOnce('p2')
  postMode = 'block'
  const rBlock = await runOnce('p3')

  trace(c, 2, 'projector_post_execute_and_block', {
    postOrder,
    rValOk: !rVal.isError ? rVal.value : null,
    rValText: rVal.content[0]?.type === 'text' ? rVal.content[0].text : null,
    rValMeta: rVal.meta ?? null,
    rValConcludes: !rVal.isError ? Boolean(rVal.concludesTurn) : false,
    rBothErr: rBoth.isError ? rBoth.error.message : null,
    rBlockErr: rBlock.isError ? rBlock.error.message : null,
    rBlockCode: rBlock.isError ? rBlock.error.info?.code ?? null : null,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_pipeline_cancellation_fusion_and_output_contracts'
  const { ctx } = await mountBase()
  const pipeline = new ToolExecutionPipeline(ctx)

  const hostile = Object.create(null)
  Object.defineProperty(hostile, 'message', { get() { throw new Error('boom') } })
  const errMsgs = [
    toolErrorMessage(new Error('std')),
    toolErrorMessage({ message: 'obj-msg' }),
    toolErrorMessage(42),
    toolErrorMessage(hostile),
  ]

  ctx.tools.register(textTool('bad_out', async () => 123 as never))
  ctx.tools.register(textTool('bad_proj', async () => 'ok', {
    projectContent: () => { throw new Error('proj-boom') },
  }))
  let postRanOnBadProj = false
  ctx.on('tools/post-execute', (exec, _res, next) => {
    if (exec.name === 'bad_proj') postRanOnBadProj = true
    return next()
  })

  const runTool = async (name: string, id: string, signal = new AbortController().signal) => {
    const p = await pipeline.prepare({ callId: ToolCallId(id), name, arguments: {}, signal })
    if (p.kind !== 'dispatch') return pipeline.complete(p.exec, p)
    const d = await pipeline.dispatch(p.exec)
    return pipeline.complete(p.exec, d)
  }

  const rBadOut = await runTool('bad_out', 'bo1')
  const rBadProj = await runTool('bad_proj', 'bp1')

  trace(c, 1, 'error_messages_and_output_contracts', {
    errMsgs,
    badOutCode: rBadOut.isError ? rBadOut.error.info?.code ?? null : null,
    badProjErr: rBadProj.isError ? rBadProj.error.message : null,
    postRanOnBadProj,
  })

  const warnings: string[] = []
  const origWarn = ctx.logger.warn.bind(ctx.logger)
  ctx.logger.warn = (msg: string) => { warnings.push(msg) }
  const obsSeen: string[] = []
  ctx.on('tools/result', (exec, res) => {
    obsSeen.push(`${exec.name}:${exec.callId}:${res.isError ? 'err' : 'ok'}`)
    if (exec.name === 'obs_fail') throw new Error('obs-sync-boom')
  })

  ctx.tools.register(textTool('obs_fail', async () => 'fine'))
  const rObs = await runTool('obs_fail', 'of1')

  const preAborted = new AbortController()
  preAborted.abort('pre')
  const rPreAb = await runTool('obs_fail', 'pa1', preAborted.signal)

  const liveCtrl = new AbortController()
  ctx.tools.register(textTool('abort_live', async (_args, exec) => {
    liveCtrl.abort('stop')
    return exec.signal.aborted ? 'saw-abort' : 'missed-abort'
  }))
  const rLiveAb = await runTool('abort_live', 'la1', liveCtrl.signal)

  ctx.logger.warn = origWarn

  const modeUnknown = pipeline.executionMode({ callId: ToolCallId('m1'), name: 'nope', arguments: {}, signal: new AbortController().signal })
  ctx.tools.register(textTool('par_ok', async () => 'p', { isConcurrencySafe: () => true }))
  ctx.tools.register(textTool('par_truthy', async () => 'p', { isConcurrencySafe: () => 1 as never }))
  ctx.tools.register(textTool('par_throw', async () => 'p', { isConcurrencySafe: () => { throw new Error('cls') } }))

  trace(c, 2, 'cancellation_observer_and_modes', {
    rObsOk: !rObs.isError ? rObs.value : null,
    warnCount: warnings.length,
    warnHasSyncBoom: warnings.some(w => w.includes('obs-sync-boom')),
    obsSeenHasOf1: obsSeen.includes('obs_fail:of1:ok'),
    preAbCode: rPreAb.isError ? rPreAb.error.info?.code ?? null : null,
    liveAbCode: rLiveAb.isError ? rLiveAb.error.info?.code ?? null : null,
    modes: [
      modeUnknown.kind,
      pipeline.executionMode({ callId: ToolCallId('m2'), name: 'par_ok', arguments: {}, signal: new AbortController().signal }).kind,
      pipeline.executionMode({ callId: ToolCallId('m3'), name: 'par_truthy', arguments: {}, signal: new AbortController().signal }).kind,
      pipeline.executionMode({ callId: ToolCallId('m4'), name: 'par_throw', arguments: {}, signal: new AbortController().signal }).kind,
    ],
  })
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_batch_scheduling_barriers_abort_and_session_log'
  const { ctx } = await mountBase()
  const pipeline = new ToolExecutionPipeline(ctx)

  const badMaxErr = await captureAsyncErr(executeToolBatch({
    calls: [],
    signal: new AbortController().signal,
    maxParallelToolCalls: 0,
  }, pipeline, () => 2))

  let allowPar = true
  const events: string[] = []
  ctx.tools.register(textTool('p_tool', async (args) => {
    const v = (args as { v?: string }).v ?? ''
    events.push(`start:${v}`)
    await Promise.resolve()
    events.push(`end:${v}`)
    return `res:${v}`
  }, { isConcurrencySafe: () => allowPar }))
  ctx.tools.register(textTool('e_tool', async (args) => {
    const v = (args as { v?: string }).v ?? ''
    events.push(`excl:${v}`)
    allowPar = false
    return `ex:${v}`
  }))

  const sess = Session.create(SessionId('batch-sess'))
  const agent = { id: sess.id, session: sess } as never
  const res = await executeToolBatch({
    calls: [
      { type: 'tool-call', id: ToolCallId('c1'), name: 'p_tool', arguments: '{"v":"1"}' },
      { type: 'tool-call', id: ToolCallId('c2'), name: 'p_tool', arguments: '{"v":"2"}' },
      { type: 'tool-call', id: ToolCallId('c3'), name: 'e_tool', arguments: '{"v":"3"}' },
      { type: 'tool-call', id: ToolCallId('c4'), name: 'p_tool', arguments: 'not-json' },
    ],
    signal: new AbortController().signal,
    agent,
    log: { turn: 1, step: 1 },
  }, pipeline, () => 2)

  trace(c, 1, 'batch_order_range_error_and_session_log', {
    badMaxName: badMaxErr.name,
    badMaxMsg: badMaxErr.message,
    events,
    resultIds: res.results.map(r => r.callId),
    resultTexts: res.results.map(r => r.result.content[0]?.type === 'text' ? r.result.content[0].text : ''),
    resultErrors: res.results.map(r => r.result.isError),
    sessionEventTypes: sess.snapshotEvents().map(e => e.type),
    concluded: res.concluded,
  })

  const abCtrl = new AbortController()
  const abRes = await executeToolBatch({
    calls: [
      { type: 'tool-call', id: ToolCallId('s1'), name: 'p_tool', arguments: '{"v":"a"}' },
      { type: 'tool-call', id: ToolCallId('s2'), name: 'p_tool', arguments: '{"v":"b"}' },
    ],
    signal: abCtrl.signal,
    agent,
    log: { turn: 1, step: 2 },
  }, {
    executionMode: () => ({ kind: 'exclusive' }),
    prepare: async (exec) => {
      if (exec.callId === ToolCallId('s1')) abCtrl.abort('cut')
      return {
        kind: 'final-result',
        exec: exec as never,
        result: { content: [{ type: 'text', text: `ok:${exec.callId}` }], isError: false, value: 'ok' },
      }
    },
    dispatch: async () => { throw new Error('unused') },
    complete: async (_exec, outcome) => outcome.result,
  } as never, () => 1)

  const failRes = await captureAsyncErr(executeToolBatch({
    calls: [
      { type: 'tool-call', id: ToolCallId('f1'), name: 'p_tool', arguments: '' },
      { type: 'tool-call', id: ToolCallId('f2'), name: 'p_tool', arguments: '' },
    ],
    signal: new AbortController().signal,
  }, {
    executionMode: () => ({ kind: 'exclusive' }),
    prepare: async (exec) => {
      if (exec.callId === ToolCallId('f2')) throw new Error('sched-boom')
      return {
        kind: 'final-result',
        exec: exec as never,
        result: { content: [{ type: 'text', text: 'first-ok' }], isError: false, value: 'ok' },
      }
    },
    dispatch: async () => { throw new Error('unused') },
    complete: async (_exec, outcome) => outcome.result,
  } as never, () => 1))

  trace(c, 2, 'batch_abort_skip_and_scheduler_failure', {
    abIds: abRes.results.map(r => r.callId),
    abCodes: abRes.results.map(r => r.result.isError ? r.result.error.info?.code ?? null : null),
    failName: failRes.name,
    failMsg: failRes.message,
  })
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
