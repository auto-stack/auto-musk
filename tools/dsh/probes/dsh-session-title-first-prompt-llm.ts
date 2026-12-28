// Behavioral trace probe for PLAN-158 (`@deepseek-ai/dsh-session-title-first-prompt-llm`).
import { Context } from '@deepseek-ai/cordis'
import LlmRuntime, { LlmAdapter, ReasoningEffortId, ToolCallId } from '@deepseek-ai/dsh-llm'
import type { GenerateOptions, LlmResolvedModelInfo, StreamChunk } from '@deepseek-ai/dsh-llm'
import type { SessionTitleProvider } from '@deepseek-ai/dsh-session-title'
import * as plugin from '@deepseek-ai/dsh-session-title-first-prompt-llm'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

class ProbeAdapter extends LlmAdapter {
  readonly requests: GenerateOptions[] = []
  constructor(
    private readonly script: readonly StreamChunk[],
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

function makeHarness(script: readonly StreamChunk[], efforts?: readonly string[]) {
  const ctx = new Context()
  let registered: SessionTitleProvider | undefined
  ;(ctx as unknown as { sessionTitle: { register: (p: SessionTitleProvider) => void } }).sessionTitle = {
    register(provider) {
      registered = provider
    },
  }
  const adapter = new ProbeAdapter(script, efforts)
  return {
    ctx,
    adapter,
    async boot() {
      await ctx.plugin(LlmRuntime)
      ctx.llm.registerAdapter(['title-route'], adapter)
      plugin.apply(ctx, {
        targetWords: 5,
        targetCjkCharacters: 10,
        maxInputBytes: 1000,
        maxOutputTokens: 32,
        timeoutMs: 1000,
        provider: 'title-route',
        model: 'title-model',
      })
      return registered!
    },
  }
}

function reqOf(sessionId: string, messages: Array<{ seq: number; text: string }>) {
  return {
    session: makeFakeSession(sessionId) as never,
    messages: messages as never,
    signal: new AbortController().signal,
  }
}

async function tryGen(provider: SessionTitleProvider, sessionId: string, messages: Array<{ seq: number; text: string }>) {
  try {
    const res = await provider.generate(reqOf(sessionId, messages))
    return { ok: true, title: res.title, messageSeqs: res.messageSeqs, model: res.model }
  } catch (err) {
    return { ok: false, msg: (err as Error).message }
  }
}

function tryApply(cfg: Record<string, unknown>): string {
  const ctx = new Context()
  ;(ctx as unknown as { sessionTitle: { register: (p: SessionTitleProvider) => void } }).sessionTitle = {
    register() {},
  }
  try {
    plugin.apply(ctx, cfg as never)
    return 'OK'
  } catch (err) {
    return (err as Error).message
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_registration_framing_and_floor_effort'
  const h = makeHarness(
    [
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'text-delta', index: 0, text: 'First title' },
      { type: 'finish', reason: { kind: 'stop' } },
    ],
    ['low', 'high', 'max'],
  )
  const provider = await h.boot()
  const res = await provider.generate(reqOf('s1', [
    { seq: 2, text: 'first prompt' },
    { seq: 5, text: 'second prompt ignored' },
  ]))
  const opts = h.adapter.requests[0]!
  const promptText = opts.messages[0]?.content[0]?.type === 'text' ? opts.messages[0].content[0].text : ''
  emit(cid, 1, 'registered_provider_and_result', {
    name: plugin.name,
    inject: plugin.inject,
    id: provider.id,
    automatic: provider.automatic,
    title: res.title,
    messageSeqs: res.messageSeqs,
    model: res.model,
  })
  emit(cid, 2, 'framed_request_and_floor_effort', {
    effort: opts.reasoningEffort,
    system: opts.system,
    input: promptText,
  })
  await h.ctx.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_title_from_output_emphasis_cases'
  const samples: Array<[string, string[]]> = [
    ['multi', ['**Continuing Previous', ' Session**\n\nThe only message is "continue".']],
    ['single', ['\n  *Greeting*  \n']],
    ['inner', ['**a** and **b**\nnote']],
    ['stars', ['****']],
    ['unclosed', ['*args']],
  ]
  const out1: Record<string, unknown> = {}
  const out2: Record<string, unknown> = {}
  for (let i = 0; i < samples.length; i++) {
    const [key, deltas] = samples[i]!
    const h = makeHarness([
      { type: 'block-start', index: 0, blockType: 'text' },
      ...deltas.map((text): StreamChunk => ({ type: 'text-delta', index: 0, text })),
      { type: 'finish', reason: { kind: 'stop' } },
    ])
    const provider = await h.boot()
    const res = await provider.generate(reqOf(`s-out-${key}`, [{ seq: 1, text: 'hi' }]))
    if (i < 3) out1[key] = res.title
    else out2[key] = res.title
    await h.ctx.fiber.dispose()
  }
  emit(cid, 1, 'emphasis_unwrap_cases', out1)
  emit(cid, 2, 'emphasis_keep_cases', out2)
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_rejections_and_validation'
  const tc = makeHarness([
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: 'text' },
    { type: 'finish', reason: { kind: 'tool-calls' } },
  ])
  const mt = makeHarness([
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: 'partial' },
    { type: 'finish', reason: { kind: 'max-tokens' } },
  ])
  const blk = makeHarness([
    { type: 'block-start', index: 0, blockType: 'tool-call' },
    { type: 'tool-call-delta', index: 0, id: ToolCallId('t1'), name: 'fn', argumentsDelta: '{}' },
    { type: 'finish', reason: { kind: 'stop' } },
  ])
  const empty = makeHarness([
    { type: 'block-start', index: 0, blockType: 'reasoning' },
    { type: 'reasoning-delta', index: 0, text: 'think only' },
    { type: 'finish', reason: { kind: 'stop' } },
  ])
  const [pTc, pMt, pBlk, pEmpty] = await Promise.all([tc.boot(), mt.boot(), blk.boot(), empty.boot()])
  emit(cid, 1, 'response_rejections', {
    toolCalls: (await tryGen(pTc, 's-tc', [{ seq: 1, text: 'hi' }])).msg,
    maxTokens: (await tryGen(pMt, 's-mt', [{ seq: 1, text: 'hi' }])).msg,
    toolBlock: (await tryGen(pBlk, 's-blk', [{ seq: 1, text: 'hi' }])).msg,
    noText: (await tryGen(pEmpty, 's-empty', [{ seq: 1, text: 'hi' }])).msg,
  })
  const baseCfg = {
    targetWords: 5,
    targetCjkCharacters: 10,
    maxInputBytes: 1000,
    maxOutputTokens: 32,
    timeoutMs: 1000,
    provider: 'title-route',
    model: 'title-model',
  }
  emit(cid, 2, 'config_and_empty_request_rejections', {
    zeroWords: tryApply({ ...baseCfg, targetWords: 0 }),
    floatCjk: tryApply({ ...baseCfg, targetCjkCharacters: 1.5 }),
    extraKey: tryApply({ ...baseCfg, extra: true }),
    emptyReq: (await tryGen(pTc, 's-zero', [])).msg,
  })
  await Promise.all([tc.ctx.fiber.dispose(), mt.ctx.fiber.dispose(), blk.ctx.fiber.dispose(), empty.ctx.fiber.dispose()])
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
