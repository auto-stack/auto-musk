import {
  resolveCompactSpec,
  resolveConfig,
  resolveTargetPolicy,
  TargetPressureConfigError,
} from './rc/packages/compaction/compaction-basic/src/config.ts'
import { frameSummary, summarizeWithLlm } from './rc/packages/compaction/compaction-basic/src/summarizer.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function errInfo(fn: () => Promise<any> | any): Promise<{ msg: string; code: string; targetKey: string; isTarget: boolean }> {
  try {
    await fn()
    return { msg: '', code: '', targetKey: '', isTarget: false }
  } catch (e: any) {
    return {
      msg: String(e?.message ?? e),
      code: typeof e?.code === 'string' ? e.code : '',
      targetKey: e instanceof TargetPressureConfigError ? e.targetKey : '',
      isTarget: e instanceof TargetPressureConfigError,
    }
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_resolve_config_defaults_and_overrides'
  const def = resolveConfig()
  const ov = resolveConfig({
    thresholdRatio: 0.75,
    headroomTokens: 4000,
    retainRatio: 0.1,
    summarizationProvider: 'sum-p',
    summarizationModel: 'sum-m',
    auto: false,
    modelPolicies: [
      { provider: 'p1', model: 'm1', headroomTokens: 2048, retainTokens: 500 },
    ],
  })
  emit(cid, 1, 'defaults', {
    def,
    defFrozen: Object.isFrozen(def),
    policiesFrozen: Object.isFrozen(def.modelPolicies),
  })
  emit(cid, 2, 'overrides', {
    ov,
    pol0MaxTokens: ov.modelPolicies[0].maxTokens,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_resolve_config_validation_errors'
  const unk = await errInfo(() => resolveConfig({ bogus: 1 } as any))
  const excl = await errInfo(() => resolveConfig({ retainRatio: 0.1, retainTokens: 100 } as any))
  const retGe = await errInfo(() => resolveConfig({ thresholdRatio: 0.5, retainRatio: 0.5 }))
  const unpair = await errInfo(() => resolveConfig({ summarizationProvider: 'p' }))
  const dup = await errInfo(() => resolveConfig({
    modelPolicies: [
      { provider: 'p1', model: 'm1' },
      { provider: 'p1', model: 'm1' },
    ],
  }))
  const zeroMax = await errInfo(() => resolveConfig({ headroomTokens: 0 }))
  emit(cid, 1, 'basic_errors', {
    unk: unk.msg,
    excl: excl.msg,
    retGe: retGe.msg,
  })
  emit(cid, 2, 'policy_errors', {
    unpair: unpair.msg,
    dup: dup.msg,
    zeroMax: zeroMax.msg,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_target_policy_and_compact_spec'
  const cfg = resolveConfig({
    thresholdRatio: 0.8,
    headroomTokens: 1000,
    retainRatio: 0.1,
    modelPolicies: [
      { provider: 'p1', model: 'm1', retainTokens: 500, headroomTokens: 2000 },
    ],
  })
  const polMatch = resolveTargetPolicy(cfg, { provider: 'p1', model: 'm1' })
  const polMiss = resolveTargetPolicy(cfg, { provider: 'p2', model: 'm2' })
  const specRatio = resolveCompactSpec(polMiss, 10000, 500)
  const specCap = resolveCompactSpec(polMatch, 10000, 500)
  emit(cid, 1, 'resolved_specs', {
    polMatch,
    polMiss,
    specRatio,
    specCap,
  })

  const eCw = await errInfo(() => resolveCompactSpec(polMiss, 0, 0))
  const eRct = await errInfo(() => resolveCompactSpec(polMiss, 10000, -1))
  const eMsgB = await errInfo(() => resolveCompactSpec(polMiss, 1000, 1000))
  const ePresB = await errInfo(() => resolveCompactSpec(polMiss, 1000, 200))
  const eRet = await errInfo(() => resolveCompactSpec(
    resolveTargetPolicy(resolveConfig({ headroomTokens: 100, modelPolicies: [{ provider: 'x', model: 'y', retainTokens: 900 }] }), { provider: 'x', model: 'y' }),
    1000,
    100,
  ))
  emit(cid, 2, 'spec_errors', {
    eCw,
    eRct,
    eMsgB,
    ePresB,
    eRet,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function* makeStream(chunks: any[]) {
  for (const c of chunks) yield c
}

function makeAgent(reqCfg: any, opts: any = {}) {
  return {
    options: opts,
    session: {
      id: 'sess-cb',
      requestHeader() { return reqCfg === undefined ? undefined : { config: reqCfg } },
      toolHistory() { return [] },
    },
  } as any
}

async function case4(): Promise<void> {
  const cid = 'case_4_frame_and_summarize_with_llm'
  const framed = frameSummary([{ type: 'text', text: 'summary body' }])
  const seenOpts: any[] = []
  let nextChunks: any[] = []
  const ctx = {
    llm: {
      stream(opts: any) {
        seenOpts.push({
          provider: opts.provider,
          model: opts.model,
          purpose: opts.purpose,
          maxTokens: opts.maxTokens,
          sessionId: opts.sessionId,
          msgCount: opts.messages.length,
          toolCount: opts.tools?.length ?? -1,
          lastRole: opts.messages[opts.messages.length - 1].role,
          lastHasTag: opts.messages[opts.messages.length - 1].content[0].text.includes('<compacted-summary>'),
        })
        return makeStream(nextChunks)
      },
    },
  } as any

  nextChunks = [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: 'OK summary' },
    { type: 'block-end', index: 0, block: { type: 'text', text: 'OK summary' } },
    { type: 'usage', usage: { inputTokens: 10, outputTokens: 5 } },
    { type: 'finish', reason: { kind: 'stop' } },
  ]
  const okRes = await summarizeWithLlm(
    ctx,
    { summarizationProvider: 'cfg-p', summarizationModel: 'cfg-m', maxTokens: 256 },
    { messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }], tools: [{ name: 't1', description: 'd', parameters: {} }] as any },
    makeAgent({ provider: 'hdr-p', model: 'hdr-m' }),
  )
  nextChunks = [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: 'hdr' },
    { type: 'block-end', index: 0, block: { type: 'text', text: 'hdr' } },
    { type: 'finish', reason: { kind: 'stop' } },
  ]
  await summarizeWithLlm(
    ctx,
    { summarizationProvider: '', summarizationModel: '', maxTokens: 128 },
    { messages: [] },
    makeAgent({ provider: 'hdr-p', model: 'hdr-m' }, { provider: 'opt-p', model: 'opt-m' }),
  )
  await summarizeWithLlm(
    ctx,
    { summarizationProvider: '', summarizationModel: '', maxTokens: 128 },
    { messages: [] },
    makeAgent(undefined, { provider: 'opt-p', model: 'opt-m' }),
  )
  emit(cid, 1, 'frame_and_success', {
    framed,
    okSummary: okRes.summary,
    okFlag: okRes.llmStreamCall,
    okUsage: okRes.usage,
    seenOpts,
  })

  const eMissing = await errInfo(() => summarizeWithLlm(
    ctx,
    { summarizationProvider: '', summarizationModel: '', maxTokens: 128 },
    { messages: [] },
    makeAgent(undefined, {}),
  ))
  nextChunks = [{ type: 'finish', reason: { kind: 'max-tokens' } }]
  const eMax = await errInfo(() => summarizeWithLlm(
    ctx,
    { summarizationProvider: 'p', summarizationModel: 'm', maxTokens: 64 },
    { messages: [] },
    makeAgent(undefined, {}),
  ))
  nextChunks = [{ type: 'finish', reason: { kind: 'error', failure: { message: 'boom', code: 'PROVIDER_ERR' } } }]
  const eFail = await errInfo(() => summarizeWithLlm(
    ctx,
    { summarizationProvider: 'p', summarizationModel: 'm', maxTokens: 64 },
    { messages: [] },
    makeAgent(undefined, {}),
  ))
  nextChunks = [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: '   ' },
    { type: 'block-end', index: 0, block: { type: 'text', text: '   ' } },
    { type: 'finish', reason: { kind: 'stop' } },
  ]
  const eBlank = await errInfo(() => summarizeWithLlm(
    ctx,
    { summarizationProvider: 'p', summarizationModel: 'm', maxTokens: 64 },
    { messages: [] },
    makeAgent(undefined, {}),
  ))
  emit(cid, 2, 'summarizer_errors', {
    eMissing: eMissing.msg,
    eMaxMsg: eMax.msg,
    eMaxCode: eMax.code,
    eFailMsg: eFail.msg,
    eFailCode: eFail.code,
    eBlank: eBlank.msg,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
