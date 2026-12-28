// Behavioral trace probe for PLAN-157 (`@deepseek-ai/dsh-session-title-llm`).
import { Context } from '@deepseek-ai/cordis'
import LlmRuntime, { LlmAdapter, ReasoningEffortId, ToolCallId } from '@deepseek-ai/dsh-llm'
import type { GenerateOptions, LlmResolvedModelInfo, StreamChunk } from '@deepseek-ai/dsh-llm'
import { SessionTitleProviderId } from '@deepseek-ai/dsh-session-title'
import { MAX_TIMER_DELAY_MS } from '@deepseek-ai/dsh-timeout'
import {
  SESSION_TITLE_TIMEOUT_CODE,
  executeSessionTitleLlm,
  resolveSessionTitleLlmConfig,
} from '@deepseek-ai/dsh-session-title-llm'
import type { SessionTitleLlmConfig } from '@deepseek-ai/dsh-session-title-llm'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

class ProbeAdapter extends LlmAdapter {
  readonly requests: GenerateOptions[] = []
  constructor(
    private readonly script: readonly StreamChunk[],
    private readonly onDispatch?: () => void,
    private readonly efforts?: readonly string[],
  ) {
    super()
  }

  override resolveModel(provider: string, model: string): Promise<LlmResolvedModelInfo> {
    const efforts = this.efforts
    return Promise.resolve({
      provider,
      id: model,
      name: model,
      ...(efforts === undefined || efforts.length === 0
        ? {}
        : { reasoning: { efforts: efforts.map(id => ({ id: ReasoningEffortId(id), name: id })) } }),
    })
  }

  override async * stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    this.onDispatch?.()
    this.requests.push(options)
    yield * this.script
  }
}

function makeFakeSession(id: string) {
  const events: Array<{ type: string; data: unknown }> = []
  return {
    id,
    events,
    append(type: string, data: unknown) {
      events.push({ type, data })
    },
  }
}

function tryCfg(fn: () => unknown): string {
  try {
    fn()
    return 'OK'
  } catch (err) {
    return (err as Error).message
  }
}

async function tryExec(fn: () => Promise<unknown>): Promise<{ ok: boolean; msg?: string; code?: string; val?: unknown }> {
  try {
    const val = await fn()
    return { ok: true, val }
  } catch (err) {
    const e = err as Error & { code?: string }
    return { ok: false, msg: e.message, ...(e.code === undefined ? {} : { code: e.code }) }
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_config_validation_and_freeze'
  const base: SessionTitleLlmConfig = { maxInputBytes: 1000, maxOutputTokens: 32, timeoutMs: 1000 }
  const resolved = resolveSessionTitleLlmConfig(base)
  emit(cid, 1, 'valid_frozen_config', {
    timeoutCode: SESSION_TITLE_TIMEOUT_CODE,
    frozen: Object.isFrozen(resolved),
    maxInputBytes: resolved.maxInputBytes,
    maxOutputTokens: resolved.maxOutputTokens,
    timeoutMs: resolved.timeoutMs,
  })
  emit(cid, 2, 'invalid_config_errors', {
    nullCfg: tryCfg(() => resolveSessionTitleLlmConfig(null as never)),
    extraKey: tryCfg(() => resolveSessionTitleLlmConfig({ ...base, extra: true } as SessionTitleLlmConfig)),
    zeroMax: tryCfg(() => resolveSessionTitleLlmConfig({ ...base, maxInputBytes: 0 })),
    floatTok: tryCfg(() => resolveSessionTitleLlmConfig({ ...base, maxOutputTokens: 1.5 })),
    overTimer: tryCfg(() => resolveSessionTitleLlmConfig({ ...base, timeoutMs: MAX_TIMER_DELAY_MS + 1 })),
    halfPair: tryCfg(() => resolveSessionTitleLlmConfig({ ...base, provider: 'only-p' })),
    emptyPair: tryCfg(() => resolveSessionTitleLlmConfig({ ...base, provider: '', model: 'm' })),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_dispatch_logging_and_selector'
  const ctx = new Context()
  await ctx.plugin(LlmRuntime)
  const session = makeFakeSession('s-dispatch')
  let loggedAtDispatch = false
  const adapter = new ProbeAdapter(
    [
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'text-delta', index: 0, text: '  标题  ' },
      { type: 'finish', reason: { kind: 'stop' } },
    ],
    () => { loggedAtDispatch = session.events.some(e => e.type === 'session/title-llm-request') },
    ['off', 'low', 'high'],
  )
  ctx.llm.registerAdapter(['route-a'], adapter)
  const cfg = resolveSessionTitleLlmConfig({ maxInputBytes: 1000, maxOutputTokens: 32, timeoutMs: 1000 })
  const res = await executeSessionTitleLlm(
    ctx,
    cfg,
    {
      session: session as never,
      messages: [],
      route: { provider: 'route-a', model: 'model-a' },
      signal: new AbortController().signal,
    },
    SessionTitleProviderId('prov-1'),
    {
      system: 'sys',
      input: 'hello',
      messageSeqs: [1 as never, 2 as never],
      selectReasoningEffort: model => model.reasoning?.efforts[0]?.id,
    },
  )
  const opts = adapter.requests[0]!
  const logged = session.events[0]!.data as Record<string, unknown>
  emit(cid, 1, 'dispatched_and_logged', {
    loggedAtDispatch,
    frozenOpts: Object.isFrozen(opts),
    purpose: opts.purpose,
    maxTokens: opts.maxTokens,
    effort: opts.reasoningEffort,
    system: opts.system,
    msgSeqs: logged.messageSeqs,
    titleProvider: logged.titleProvider,
    blocks: res.blocks,
    finish: res.finish,
    model: res.model,
  })

  const s2 = makeFakeSession('s-override')
  const a2 = new ProbeAdapter([
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: 'partial' },
    { type: 'block-start', index: 1, blockType: 'tool-call' },
    { type: 'tool-call-delta', index: 1, id: ToolCallId('tc-1'), name: 'fn', argumentsDelta: '{}' },
    { type: 'finish', reason: { kind: 'tool-calls' } },
  ])
  ctx.llm.registerAdapter(['override-r'], a2)
  const c2 = resolveSessionTitleLlmConfig({
    maxInputBytes: 1000,
    maxOutputTokens: 16,
    timeoutMs: 1000,
    provider: 'override-r',
    model: 'override-m',
  })
  const r2 = await executeSessionTitleLlm(
    ctx,
    c2,
    { session: s2 as never, messages: [], signal: new AbortController().signal },
    SessionTitleProviderId('prov-2'),
    {
      system: 's2',
      input: 'hi',
      messageSeqs: [3 as never],
      selectReasoningEffort: () => undefined,
    },
  )
  emit(cid, 2, 'override_and_tool_calls_finish', {
    hasEffortProp: Object.prototype.hasOwnProperty.call(a2.requests[0]!, 'reasoningEffort'),
    model: r2.model,
    finish: r2.finish,
    blockCount: r2.blocks.length,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_bounds_errors_and_abort'
  const ctx = new Context()
  await ctx.plugin(LlmRuntime)
  const errAdapter = new ProbeAdapter([
    { type: 'finish', reason: { kind: 'error', failure: { message: 'boom', code: 'SERVER' } } },
  ])
  ctx.llm.registerAdapter(['r'], errAdapter)
  const cfg = resolveSessionTitleLlmConfig({ maxInputBytes: 10, maxOutputTokens: 16, timeoutMs: 1000 })
  const baseReq = (sig = new AbortController().signal, route?: { provider: string; model: string }) => ({
    session: makeFakeSession('s-err') as never,
    messages: [],
    ...(route === undefined ? {} : { route }),
    signal: sig,
  })
  const ctrl = new AbortController()
  ctrl.abort(new Error('caller stopped'))
  const preAborted = await tryExec(() => executeSessionTitleLlm(
    ctx,
    cfg,
    baseReq(ctrl.signal, { provider: 'r', model: 'm' }),
    SessionTitleProviderId('p'),
    { system: 's', input: 'ok', messageSeqs: [1 as never], selectReasoningEffort: () => undefined },
  ))
  const emptySeqs = await tryExec(() => executeSessionTitleLlm(
    ctx,
    cfg,
    baseReq(undefined, { provider: 'r', model: 'm' }),
    SessionTitleProviderId('p'),
    { system: 's', input: 'ok', messageSeqs: [], selectReasoningEffort: () => undefined },
  ))
  const utf8Input = '标题:"番茄"'
  const utf8Bytes = Buffer.byteLength(utf8Input, 'utf8')
  const tooBig = await tryExec(() => executeSessionTitleLlm(
    ctx,
    resolveSessionTitleLlmConfig({ maxInputBytes: utf8Bytes - 1, maxOutputTokens: 16, timeoutMs: 1000 }),
    baseReq(undefined, { provider: 'r', model: 'm' }),
    SessionTitleProviderId('p'),
    { system: 's', input: utf8Input, messageSeqs: [1 as never], selectReasoningEffort: () => undefined },
  ))
  const noRoute = await tryExec(() => executeSessionTitleLlm(
    ctx,
    cfg,
    baseReq(),
    SessionTitleProviderId('p'),
    { system: 's', input: 'ok', messageSeqs: [1 as never], selectReasoningEffort: () => undefined },
  ))
  emit(cid, 1, 'precondition_rejections', {
    preAbortedMsg: preAborted.msg,
    emptySeqsMsg: emptySeqs.msg,
    tooBigMsg: tooBig.msg,
    noRouteMsg: noRoute.msg,
    dispatches: errAdapter.requests.length,
  })

  const failSession = makeFakeSession('s-fail')
  const termErr = await tryExec(() => executeSessionTitleLlm(
    ctx,
    cfg,
    { session: failSession as never, messages: [], route: { provider: 'r', model: 'm' }, signal: new AbortController().signal },
    SessionTitleProviderId('p'),
    { system: 's', input: 'ok', messageSeqs: [1 as never], selectReasoningEffort: () => undefined },
  ))
  emit(cid, 2, 'terminal_error_finish', {
    ok: termErr.ok,
    msg: termErr.msg,
    code: termErr.code,
    loggedCount: failSession.events.length,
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

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
