import {
  ROLE_OVERHEAD,
  estimateContent,
  estimateMessage,
  estimateStructuralBlock,
  estimateSystemMessage,
  estimateToolsTokens,
} from '@deepseek-ai/dsh-token-meter/estimate'
import { deriveTurnTokenUsage } from '@deepseek-ai/dsh-token-meter/client'
import { commitSurfaceTokens, planSurfaceTokens } from './rc/packages/llm/token-meter/src/surface-fold.ts'
import { priceSurface } from './rc/packages/llm/token-meter/src/route-pricing.ts'
import { createUserMessage, type ContentBlock, type Message } from '@deepseek-ai/dsh-llm'
import { SessionSeq, type SessionEvent, type SurfaceEvent } from '@deepseek-ai/dsh-session'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function ev<K extends SessionEvent['type']>(seq: number, type: K, data: SessionEvent<K>['data'], surfaceOp?: unknown): SessionEvent {
  return { type, seq: SessionSeq(seq), time: seq, data, ...(surfaceOp !== undefined ? { surfaceOp } : {}) } as SessionEvent
}

function makeAsstMsg(provider: string, model: string, text: string) {
  return {
    role: 'assistant' as const,
    id: `m-${provider}-${model}`,
    source: { provider, model },
    content: [{ type: 'text' as const, text }],
  }
}

function case1(): void {
  const id = 'case_1_v01_estimate_blocks_messages_and_tools'
  const textBlock: ContentBlock = { type: 'text', text: 'hello' }
  const cjkBlock: ContentBlock = { type: 'text', text: '你好世界测试' }
  const reasonBlock: ContentBlock = { type: 'reasoning', text: 'abcdefgh' }
  const toolBlock: ContentBlock = { type: 'tool-call', id: 'tc1' as never, name: 'read_file', arguments: '{"path":"a.ts"}' }
  const imgPlain = { type: 'image', attachment: { id: 'img1', mediaType: 'image/png', size: 10, sha256: 'abc' } } as unknown as ContentBlock
  const imgOff = { type: 'image', attachment: { id: 'img1', mediaType: 'image/png', size: 10, sha256: 'abc' }, offloaded: true } as unknown as ContentBlock
  const customBlock = { type: 'custom-x', payload: 123 } as unknown as ContentBlock

  emit(id, 1, 'estimate_blocks', {
    role_overhead: ROLE_OVERHEAD,
    content_mixed: estimateContent([textBlock, cjkBlock, reasonBlock, toolBlock, customBlock]),
    img_plain: estimateStructuralBlock(imgPlain),
    img_off_eq: estimateStructuralBlock(imgPlain) === estimateStructuralBlock(imgOff),
  })

  const sysEmpty: Message = { role: 'system', content: [] }
  const sysText: Message = { role: 'system', content: [{ type: 'text', text: 'Be helpful.' }] }
  const sysMixed: Message = { role: 'system', content: [{ type: 'text', text: 'Hi ' }, customBlock] }
  const userMsg: Message = { role: 'user', id: 'u1' as never, source: { kind: 'user' }, content: [textBlock, cjkBlock] }
  const hdrEmpty = { config: { provider: 'p', model: 'm' }, tools: [] }
  const hdrTools = {
    config: { provider: 'p', model: 'm' },
    tools: [{ name: 'bash', description: 'Run shell', parameters: { type: 'object', properties: {} } }],
  }
  emit(id, 2, 'estimate_messages_and_tools', {
    sys_empty: estimateSystemMessage(sysEmpty),
    sys_text: estimateSystemMessage(sysText),
    sys_mixed: estimateSystemMessage(sysMixed),
    msg_sys: estimateMessage(sysText),
    msg_user: estimateMessage(userMsg),
    tools_undef: estimateToolsTokens(undefined),
    tools_empty: estimateToolsTokens(hdrEmpty as never),
    tools_some: estimateToolsTokens(hdrTools as never),
  })
  console.log(`CASE_PASS|${id}`)
}

function case2(): void {
  const id = 'case_2_v02_surface_fold_and_route_pricing'
  const u1 = createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text: 'first' }] })
  const u2 = createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text: 'second message here' }] })
  const u3 = createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text: 'summary' }] })
  const nodes: Parameters<typeof commitSurfaceTokens>[0] = []
  const e1 = ev(1, 'user/message', u1, 'append') as SurfaceEvent
  const p1 = planSurfaceTokens(nodes, e1)
  commitSurfaceTokens(nodes, p1)
  const e2 = ev(2, 'user/message', u2, 'append') as SurfaceEvent
  const p2 = planSurfaceTokens(nodes, e2)
  commitSurfaceTokens(nodes, p2)
  const e3 = ev(3, 'user/message', u3, { startSeq: 1, endSeq: 2 }) as SurfaceEvent
  const p3 = planSurfaceTokens(nodes, e3)
  commitSurfaceTokens(nodes, p3)
  let badRangeErr = ''
  try {
    planSurfaceTokens(nodes, ev(4, 'user/message', u3, { startSeq: 9, endSeq: 10 }) as SurfaceEvent)
  } catch (err) {
    badRangeErr = err instanceof Error ? err.message : String(err)
  }
  emit(id, 1, 'surface_plan_commit', {
    p1_delta: p1.deltaTokens,
    p2_delta: p2.deltaTokens,
    p3_delta: p3.deltaTokens,
    after_len: nodes.length,
    after_seq: (nodes[0] as { seq: number }).seq,
    bad_range_err: badRangeErr,
  })

  const imgRef = { id: 'i1', mediaType: 'image/png', size: 10, sha256: 'aa' }
  const fileRef = { id: 'f1', name: 'note.txt', mediaType: 'text/plain', size: 42 }
  const mixMsg = createUserMessage({
    source: { kind: 'user' },
    content: [
      { type: 'text', text: 'look' },
      { type: 'image', attachment: imgRef } as unknown as ContentBlock,
      { type: 'file', attachment: fileRef } as unknown as ContentBlock,
    ],
  })
  const rNodes: Parameters<typeof commitSurfaceTokens>[0] = []
  const mp = planSurfaceTokens(rNodes, ev(5, 'user/message', mixMsg, 'append') as SurfaceEvent)
  commitSurfaceTokens(rNodes, mp)
  const basePriced = priceSurface(rNodes as never, undefined, undefined)
  const routePriced = priceSurface(
    rNodes as never,
    { priceImages: (imgs) => imgs.map(() => ({ visualTokens: 250, text: '[image]' })) },
    (ref) => `FILE:${(ref as { name?: string }).name ?? 'x'}`,
  )
  let mismatchErr = ''
  try {
    priceSurface(rNodes as never, { priceImages: () => [] }, undefined)
  } catch (err) {
    mismatchErr = err instanceof Error ? err.message : String(err)
  }
  emit(id, 2, 'route_pricing', {
    base_total: basePriced.surfaceTokens,
    route_total: routePriced.surfaceTokens,
    route_heuristic_kept: routePriced.nodes[0]?.heuristicTokens === basePriced.nodes[0]?.tokens,
    mismatch_err: mismatchErr,
  })
  console.log(`CASE_PASS|${id}`)
}

function case3(): void {
  const id = 'case_3_v03_turn_usage_valid_and_retries'
  const u1 = deriveTurnTokenUsage([
    ev(0, 'turn/start', { turn: 1 }),
    ev(1, 'step/start', { turn: 1, step: 1 }),
    ev(2, 'assistant/message', {
      turn: 1, step: 1,
      stream: [{ type: 'chunk', time: 2, chunk: { type: 'usage', usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 } } }] as never,
      usage: { inputTokens: 10, outputTokens: 5, cacheReadTokens: 20, cacheWriteTokens: 4, reasoningTokens: 2, totalTokens: 39 },
      message: makeAsstMsg('p1', 'm1', 'hi') as never,
    }),
    ev(3, 'step/end', { turn: 1, step: 1 }),
    ev(4, 'turn/end', { turn: 1, reason: { kind: 'completed' } }),
  ])
  const u2 = deriveTurnTokenUsage([
    ev(0, 'turn/start', { turn: 1 }),
    ev(1, 'step/start', { turn: 1, step: 1 }),
    ev(2, 'assistant/message', {
      turn: 1, step: 1,
      stream: [{ type: 'chunk', time: 2, chunk: { type: 'usage', usage: { inputTokens: 10, outputTokens: 5, cacheReadTokens: 3, cacheWriteTokens: 2 } } }] as never,
      message: makeAsstMsg('p1', 'm1', 'hi') as never,
    }),
    ev(3, 'step/end', { turn: 1, step: 1 }),
    ev(4, 'turn/end', { turn: 1, reason: { kind: 'completed' } }),
  ])
  emit(id, 1, 'turn_usage_single_step', {
    u1_ok: u1 !== undefined,
    u1_in: u1?.uncachedInputTokens ?? -1,
    u1_out: u1?.outputTokens ?? -1,
    u1_total: u1?.totalTokens ?? -1,
    u1_cr: u1?.cacheReadTokens ?? -1,
    u1_cw: u1?.cacheWriteTokens ?? -1,
    u1_rs: u1?.reasoningTokens ?? -1,
    u1_routes: u1?.routes?.length ?? -1,
    u2_total: u2?.totalTokens ?? -1,
  })

  const uMulti = deriveTurnTokenUsage([
    ev(0, 'turn/start', { turn: 1 }),
    ev(1, 'step/start', { turn: 1, step: 1 }),
    ev(2, 'assistant/attempt', {
      turn: 1, step: 1,
      stream: [{ type: 'chunk', time: 2, chunk: { type: 'usage', usage: { inputTokens: 5, outputTokens: 2, totalTokens: 7 } } }] as never,
    } as never),
    ev(3, 'llm/retry', { turn: 1, step: 1 } as never),
    ev(4, 'llm/retry-started', { turn: 1, step: 1 } as never),
    ev(5, 'assistant/message', {
      turn: 1, step: 1,
      usage: { inputTokens: 10, outputTokens: 4, totalTokens: 14 },
      message: makeAsstMsg('p1', 'm1', 'ok') as never,
    }),
    ev(6, 'step/end', { turn: 1, step: 1 }),
    ev(7, 'step/start', { turn: 1, step: 2 }),
    ev(8, 'assistant/message', {
      turn: 1, step: 2,
      usage: { inputTokens: 6, outputTokens: 3, totalTokens: 9 },
      message: makeAsstMsg('p1', 'm1', 'again') as never,
    }),
    ev(9, 'step/end', { turn: 1, step: 2 }),
    ev(10, 'turn/end', { turn: 1, reason: { kind: 'completed' } }),
  ])
  const uDropOpt = deriveTurnTokenUsage([
    ev(0, 'turn/start', { turn: 1 }),
    ev(1, 'step/start', { turn: 1, step: 1 }),
    ev(2, 'assistant/message', {
      turn: 1, step: 1,
      usage: { inputTokens: 10, outputTokens: 4, cacheReadTokens: 2, cacheWriteTokens: 1, reasoningTokens: 1, totalTokens: 17 },
      message: makeAsstMsg('p1', 'm1', 'a') as never,
    }),
    ev(3, 'step/end', { turn: 1, step: 1 }),
    ev(4, 'step/start', { turn: 1, step: 2 }),
    ev(5, 'assistant/message', {
      turn: 1, step: 2,
      usage: { inputTokens: 5, outputTokens: 2, totalTokens: 7 },
      message: makeAsstMsg('p2', 'm2', 'b') as never,
    }),
    ev(6, 'step/end', { turn: 1, step: 2 }),
    ev(7, 'turn/end', { turn: 1, reason: { kind: 'completed' } }),
  ])
  emit(id, 2, 'turn_usage_retries_and_multi', {
    retry_total: uMulti?.totalTokens ?? -1,
    retry_has_routes: uMulti?.routes !== undefined,
    drop_total: uDropOpt?.totalTokens ?? -1,
    drop_has_cr: uDropOpt !== undefined && 'cacheReadTokens' in uDropOpt,
    drop_has_rs: uDropOpt !== undefined && 'reasoningTokens' in uDropOpt,
    drop_routes_len: uDropOpt?.routes?.length ?? -1,
  })
  console.log(`CASE_PASS|${id}`)
}

function case4(): void {
  const id = 'case_4_v04_turn_usage_fail_closed_and_overflow'
  const noStart = deriveTurnTokenUsage([ev(0, 'turn/end', { turn: 1, reason: { kind: 'completed' } })])
  const noEnd = deriveTurnTokenUsage([ev(0, 'turn/start', { turn: 1 })])
  const trailing = deriveTurnTokenUsage([
    ev(0, 'turn/start', { turn: 1 }),
    ev(1, 'turn/end', { turn: 1, reason: { kind: 'completed' } }),
    ev(2, 'step/start', { turn: 1, step: 1 }),
  ])
  const missingUsage = deriveTurnTokenUsage([
    ev(0, 'turn/start', { turn: 1 }),
    ev(1, 'step/start', { turn: 1, step: 1 }),
    ev(2, 'step/end', { turn: 1, step: 1 }),
    ev(3, 'turn/end', { turn: 1, reason: { kind: 'completed' } }),
  ])
  emit(id, 1, 'fail_closed_boundaries', {
    no_start: noStart === undefined,
    no_end: noEnd === undefined,
    trailing: trailing === undefined,
    missing_usage: missingUsage === undefined,
  })

  const badReason = deriveTurnTokenUsage([
    ev(0, 'turn/start', { turn: 1 }),
    ev(1, 'step/start', { turn: 1, step: 1 }),
    ev(2, 'assistant/message', {
      turn: 1, step: 1,
      usage: { inputTokens: 10, outputTokens: 2, reasoningTokens: 3, totalTokens: 12 },
      message: makeAsstMsg('p1', 'm1', 'x') as never,
    }),
    ev(3, 'step/end', { turn: 1, step: 1 }),
    ev(4, 'turn/end', { turn: 1, reason: { kind: 'completed' } }),
  ])
  const badTotal = deriveTurnTokenUsage([
    ev(0, 'turn/start', { turn: 1 }),
    ev(1, 'step/start', { turn: 1, step: 1 }),
    ev(2, 'assistant/message', {
      turn: 1, step: 1,
      usage: { inputTokens: 10, outputTokens: 2, cacheReadTokens: 1, cacheWriteTokens: 1, totalTokens: 15 },
      message: makeAsstMsg('p1', 'm1', 'x') as never,
    }),
    ev(3, 'step/end', { turn: 1, step: 1 }),
    ev(4, 'turn/end', { turn: 1, reason: { kind: 'completed' } }),
  ])
  const missingCacheTotal = deriveTurnTokenUsage([
    ev(0, 'turn/start', { turn: 1 }),
    ev(1, 'step/start', { turn: 1, step: 1 }),
    ev(2, 'assistant/message', {
      turn: 1, step: 1,
      usage: { inputTokens: 10, outputTokens: 2, cacheReadTokens: 1 },
      message: makeAsstMsg('p1', 'm1', 'x') as never,
    }),
    ev(3, 'step/end', { turn: 1, step: 1 }),
    ev(4, 'turn/end', { turn: 1, reason: { kind: 'completed' } }),
  ])
  const overflow = deriveTurnTokenUsage([
    ev(0, 'turn/start', { turn: 1 }),
    ev(1, 'step/start', { turn: 1, step: 1 }),
    ev(2, 'assistant/message', {
      turn: 1, step: 1,
      usage: { inputTokens: Number.MAX_SAFE_INTEGER, outputTokens: 0, totalTokens: Number.MAX_SAFE_INTEGER },
      message: makeAsstMsg('p1', 'm1', 'a') as never,
    }),
    ev(3, 'step/end', { turn: 1, step: 1 }),
    ev(4, 'step/start', { turn: 1, step: 2 }),
    ev(5, 'assistant/message', {
      turn: 1, step: 2,
      usage: { inputTokens: 1, outputTokens: 0, totalTokens: 1 },
      message: makeAsstMsg('p1', 'm1', 'b') as never,
    }),
    ev(6, 'step/end', { turn: 1, step: 2 }),
    ev(7, 'turn/end', { turn: 1, reason: { kind: 'completed' } }),
  ])
  emit(id, 2, 'fail_closed_counts_and_overflow', {
    bad_reason: badReason === undefined,
    bad_total: badTotal === undefined,
    missing_cache_total: missingCacheTotal === undefined,
    overflow: overflow === undefined,
  })
  console.log(`CASE_PASS|${id}`)
}

case1()
case2()
case3()
case4()
console.log('ALL_SPEC_PASS|4')
