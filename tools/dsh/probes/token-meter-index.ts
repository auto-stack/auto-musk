import { Context } from '@deepseek-ai/cordis'
import {
  AssistantStreamAccumulator,
  createMessage,
  createSystemMessage,
  createUserMessage,
  type ContentBlock,
  type TokenUsage,
} from '@deepseek-ai/dsh-llm'
import SessionStore, { Session, SessionId, SessionLogOffset, SessionSeq, canonicalHeader } from '@deepseek-ai/dsh-session'
import type { SessionEvent, SessionSeq as SessionSeqType } from '@deepseek-ai/dsh-session'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import TokenMeter from '@deepseek-ai/dsh-token-meter'
import { imageOffloadProjection } from '@deepseek-ai/dsh-compaction-image-offload/projection'
import { foldSurfaceProjection } from './rc/packages/llm/token-meter/src/surface-projection.ts'
import { advanceMeasurement, measurementProjectionDefinition } from './rc/packages/llm/token-meter/src/measurement-projection.ts'
import { contextBreakdownProjectionDefinition } from './rc/packages/llm/token-meter/src/breakdown-projection.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function makeEv(seq: number, type: string, data: Record<string, unknown>, surfaceOp?: unknown): SessionEvent {
  return {
    type,
    seq: SessionSeq(seq),
    time: seq,
    data,
    ...(surfaceOp !== undefined ? { surfaceOp } : {}),
  } as SessionEvent
}

function catchMsg(fn: () => unknown): string {
  try {
    fn()
    return 'OK'
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

async function case1(): Promise<void> {
  const id = 'case_1_v01_usage_and_pressure_projections'
  const claimEv = makeEv(0, 'compaction/summary', {
    shadowedRange: { start: 0, end: 1 },
    shadowedTokenCount: 30,
  })
  const armed = foldSurfaceProjection(undefined, claimEv)
  const replMsg = createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text: 'sum' }] })
  const replEv = makeEv(2, 'user/message', replMsg as unknown as Record<string, unknown>, { op: 'replace', startSeq: 0, endSeq: 1 })
  const matched = foldSurfaceProjection(armed.claim, replEv)
  const unarmed = foldSurfaceProjection(undefined, replEv)
  const badEv = makeEv(3, 'user/message', replMsg as unknown as Record<string, unknown>, { op: 'replace', startSeq: 2, endSeq: 3 })
  const badErr = catchMsg(() => foldSurfaceProjection(armed.claim, badEv))
  emit(id, 1, 'fold_surface_projection', {
    armed_delta: armed.deltaTokens,
    armed_start: armed.claim?.start ?? -1,
    armed_end: armed.claim?.end ?? -1,
    armed_tokens: armed.claim?.tokens ?? -1,
    matched_delta: matched.deltaTokens,
    matched_has_claim: matched.claim !== undefined,
    unarmed_delta: unarmed.deltaTokens,
    bad_has_msg: badErr.includes('has no adjacent shadow price'),
  })

  const ctx = new Context()
  await ctx.plugin(SessionStore)
  await ctx.plugin(SessionProjectionRegistry)
  const fiber = await ctx.plugin(TokenMeter)
  const session = ctx.sessions.create()
  session.append('request/context', { contextWindow: 1000 })
  session.append('user/message', createUserMessage({
    source: { kind: 'user' },
    content: [{ type: 'text', text: 'hello' }],
  }), { surfaceOp: 'append' })
  session.append('step/start', { turn: 1, step: 1 })
  const u1: TokenUsage = { inputTokens: 100, cacheReadTokens: 20, outputTokens: 10 }
  session.append('assistant/attempt', {
    turn: 1,
    step: 1,
    stream: [{ type: 'chunk', time: 0, chunk: { type: 'usage', usage: u1 } }],
  })
  session.append('llm/retry-started', { turn: 1, step: 1, attempt: 2 } as never)
  const u2: TokenUsage = { inputTokens: 110, cacheReadTokens: 25, cacheWriteTokens: 5, outputTokens: 15 }
  session.append('assistant/message', {
    turn: 1,
    step: 1,
    stream: [{ type: 'chunk', time: 0, chunk: { type: 'usage', usage: u2 } }],
    message: createMessage({
      role: 'assistant',
      content: [],
      source: { kind: 'model', provider: 'mock', model: 'mock' },
    }),
    usage: u2,
  }, { surfaceOp: 'append' })
  session.append('step/end', { turn: 1, step: 1 })
  const snap = ctx.sessionProjections.snapshot(session)
  const tu = snap.values.tokenUsage!
  const cp = snap.values.contextPressure!
  const svcCp = ctx.tokenMeter.contextPressure(session)
  const beforeDisposeRows = ctx.sessionProjections.checkpoint(session)
  await fiber.dispose()
  const afterDisposeUndef = ctx.get('tokenMeter') === undefined
  session.append('turn/start', { turn: 1 })
  const afterKeys = Object.keys(ctx.sessionProjections.checkpoint(session)).sort()
  const newKeys = Object.keys(ctx.sessionProjections.checkpoint(ctx.sessions.create())).sort()
  emit(id, 2, 'token_usage_and_pressure_units', {
    tu_in: tu.uncachedInputTokens,
    tu_out: tu.outputTokens,
    tu_cr: tu.cacheReadTokens,
    tu_cw: tu.cacheWriteTokens,
    cp_cw: cp.contextWindow ?? -1,
    cp_pt: cp.pressureTokens ?? -1,
    cp_proj: cp.projectedTokens ?? -1,
    svc_pt: svcCp.pressureTokens ?? -1,
    svc_cw: svcCp.contextWindow ?? -1,
    disposed_undef: afterDisposeUndef,
    kept_len: Object.keys(beforeDisposeRows).length,
    after_keys_len: afterKeys.length,
    new_keys_len: newKeys.length,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_breakdown_and_measurement_projections'
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(TokenMeter)
  const session = ctx.sessions.create()
  const sysSeq = session.append('system/message', {
    turn: 1,
    step: 1,
    message: createSystemMessage('You are terse.'),
  }, { surfaceOp: 'append' }).seq
  const uSeq = session.append('user/message', createUserMessage({
    source: { kind: 'user' },
    content: [{ type: 'text', text: 'question' }],
  }), { surfaceOp: 'append' }).seq
  session.append('request/header', {
    header: canonicalHeader({
      config: { provider: 'mock', model: 'm1' },
      tools: [{ name: 'bash', description: 'run a command', parameters: { type: 'object', properties: {} } }],
    }),
    reason: 'initial',
  })
  const b1 = ctx.sessionProjections.snapshot(session).values.contextBreakdown!
  session.append('compaction/summary', {
    compactionId: 'c1' as never,
    summary: 'sum',
    shadowedRange: { start: uSeq, end: uSeq },
    shadowedSeqs: [uSeq],
    shadowedTokenCount: b1.messageTokens,
  } as never)
  session.append('user/message', createUserMessage({
    source: { kind: 'user' },
    content: [{ type: 'text', text: 'sum' }],
  }), { surfaceOp: { op: 'replace', startSeq: uSeq, endSeq: uSeq }, sourceEventSeqs: [uSeq] })
  const b2 = ctx.sessionProjections.snapshot(session).values.contextBreakdown!
  const badStateOk = contextBreakdownProjectionDefinition.stateSchema.safeParse({ systems: 'bad' }).success
  emit(id, 1, 'context_breakdown_projection', {
    b1_sys: b1.systemTokens,
    b1_tools: b1.toolsTokens,
    b1_msg: b1.messageTokens,
    b2_sys: b2.systemTokens,
    b2_tools: b2.toolsTokens,
    b2_msg: b2.messageTokens,
    sys_seq: sysSeq,
    bad_state_ok: badStateOk,
  })
  await ctx.fiber.dispose()

  const def = measurementProjectionDefinition
  let st = def.init()
  const hdr = canonicalHeader({ config: { provider: 'mock', model: 'm1' } })
  st = def.apply(st, makeEv(0, 'request/header', { header: hdr, reason: 'initial' }))
  st = def.apply(st, makeEv(1, 'step/start', { turn: 1, step: 1 }))
  const acc = new AssistantStreamAccumulator()
  acc.push({ time: 0, chunk: { type: 'block-start', index: 0, blockType: 'text' } })
  acc.push({ time: 1, chunk: { type: 'text-delta', index: 0, text: 'hello world' } })
  acc.push({ time: 2, chunk: { type: 'block-end', index: 0, block: { type: 'text', text: 'hello world' } } })
  acc.push({ time: 3, chunk: { type: 'finish', reason: { kind: 'stop' } } })
  const u: TokenUsage = { inputTokens: 50, outputTokens: 10 }
  st = def.apply(st, makeEv(2, 'assistant/message', {
    turn: 1,
    step: 1,
    stream: [...acc.snapshot()],
    message: createMessage({
      role: 'assistant',
      content: [{ type: 'text', text: 'hello world' }],
      source: { kind: 'model', provider: 'mock', model: 'm1' },
    }),
    usage: u,
  }, 'append'))
  st = def.apply(st, makeEv(3, 'step/end', { turn: 1, step: 1 }))
  const badEv = makeEv(4, 'assistant/message', {
    turn: 1,
    step: 2,
    stream: [],
    message: createMessage({
      role: 'assistant',
      content: [],
      source: { kind: 'model', provider: 'mock', model: 'm1' },
    }),
  }, 'append')
  const stInvalid = def.apply(st, badEv)
  const stSticky = def.apply(stInvalid, makeEv(5, 'step/start', { turn: 2, step: 1 }))
  const directErr = catchMsg(() => advanceMeasurement(st, badEv))
  emit(id, 2, 'measurement_projection_unit', {
    hdr_seq: st.headerSeq ?? -1,
    step_null: st.stepStart === null,
    anchor_tokens: st.anchor?.assistantTokens ?? -1,
    anchor_in: st.anchor?.usage?.inputTokens ?? -1,
    invalid_seq: stInvalid.invalidSeq ?? -1,
    sticky_seq: stSticky.invalidSeq ?? -1,
    direct_err_match: directErr.includes('no matching step/start'),
    safe_parse_ok: def.stateSchema.safeParse(st).success,
  })
  console.log(`CASE_PASS|${id}`)
}

function case3(): void {
  const id = 'case_3_v03_token_meter_measure_and_anchors'
  const ctx = new Context()
  new SessionProjectionRegistry(ctx)
  const svc = new TokenMeter(ctx)
  const sEmpty = Session.create(SessionId('tm-empty'), [], undefined, SessionLogOffset(0), [])
  const m0 = svc.measure(sEmpty)
  const sDet = Session.create(SessionId('tm-det'), [], undefined, SessionLogOffset(0), [])
  const uMsg = createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text: 'first' }] })
  sDet.append('user/message', uMsg, { surfaceOp: 'append' })
  const snap1 = svc.measure(sDet)
  sDet.append('user/message', createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text: 'second' }] }), { surfaceOp: 'append' })
  const snap2 = svc.measure(sDet)
  emit(id, 1, 'empty_and_detached_snapshot', {
    m0_rev: m0.logRevision,
    m0_kind: m0.baseline.kind,
    m0_total: m0.totalTokens,
    m0_frozen: Object.isFrozen(m0) && Object.isFrozen(m0.baseline) && Object.isFrozen(m0.nodes),
    s1_rev: snap1.logRevision,
    s1_len: snap1.nodes.length,
    s1_sum_eq: snap1.nodes.reduce((a, n) => a + n.tokens, 0) === snap1.surfaceTokens,
    s2_rev: snap2.logRevision,
    s2_len: snap2.nodes.length,
    est_user: svc.estimateMessage(uMsg),
  })

  const sAnc = Session.create(SessionId('tm-anc'), [], undefined, SessionLogOffset(0), [])
  sAnc.append('system/message', { turn: 1, step: 1, message: createSystemMessage('sys') }, { surfaceOp: 'append' })
  sAnc.append('user/message', createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text: 'before' }] }), { surfaceOp: 'append' })
  const hdr = canonicalHeader({
    config: { provider: 'mock', model: 'm1' },
    tools: [{ name: 'read', description: 'read', parameters: { type: 'object' } }],
  })
  sAnc.append('step/start', { turn: 1, step: 1 })
  sAnc.append('request/header', { header: hdr, reason: 'initial' })
  const usage: TokenUsage = {
    inputTokens: 100,
    cacheReadTokens: 10,
    cacheWriteTokens: 5,
    outputTokens: 20,
    reasoningTokens: 8,
  }
  const acc = new AssistantStreamAccumulator()
  acc.push({ time: 0, chunk: { type: 'block-start', index: 0, blockType: 'text' } })
  acc.push({ time: 1, chunk: { type: 'text-delta', index: 0, text: 'short' } })
  acc.push({ time: 2, chunk: { type: 'block-end', index: 0, block: { type: 'text', text: 'short' } } })
  acc.push({ time: 3, chunk: { type: 'usage', usage } })
  acc.push({ time: 4, chunk: { type: 'finish', reason: { kind: 'stop' } } })
  sAnc.append('assistant/message', {
    turn: 1,
    step: 1,
    stream: [...acc.snapshot()],
    message: createMessage({
      role: 'assistant',
      content: [{ type: 'text', text: 'a much longer rewritten durable assistant answer' }],
      source: { kind: 'model', provider: 'mock', model: 'm1' },
    }),
    usage,
  }, { surfaceOp: 'append' })
  sAnc.append('step/end', { turn: 1, step: 1 })
  const logged = svc.measure(sAnc)
  const bigOverride = canonicalHeader({
    config: { provider: 'mock', model: 'm2' },
    tools: [{ name: 'read', description: 'large override '.repeat(60), parameters: { type: 'object' } }],
  })
  const overridden = svc.measure(sAnc, bigOverride)
  emit(id, 2, 'usage_anchor_and_override', {
    base_kind: logged.baseline.kind,
    base_tokens: logged.baseline.tokens,
    delta_pos: logged.surfaceDeltaTokens > 0,
    total_eq: logged.totalTokens === logged.baseline.tokens + logged.surfaceDeltaTokens,
    ov_gt: overridden.totalTokens > logged.totalTokens,
    ov_surf_eq: overridden.surfaceTokens === logged.surfaceTokens,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_route_pricing_offload_and_errors'
  const ctx = new Context()
  await ctx.plugin(SessionStore)
  await ctx.plugin(SessionProjectionRegistry)
  ctx.provide('llm', {
    imageRequestPricing(provider: string, model: string) {
      if (provider === 'mock' && model === 'vision') {
        return {
          priceImages(images: Array<{ offloaded?: boolean }>) {
            return images.map(img => ({
              visualTokens: img.offloaded === true ? 0 : 120,
              text: img.offloaded === true ? '[offloaded]' : '[img]',
            }))
          },
        }
      }
      return undefined
    },
    fileRequestText(ref: { name?: string }) {
      return `FILE:${ref.name ?? 'x'}`
    },
  })
  await ctx.plugin(TokenMeter)
  ctx.sessions.registerMessageProjection(imageOffloadProjection)
  const session = ctx.sessions.create()
  session.append('request/header', {
    header: canonicalHeader({ config: { provider: 'mock', model: 'vision' } }),
    reason: 'initial',
  })
  const imgRef = { attachmentId: 'sha256:00000001', mediaType: 'image/png', bytes: 2048, width: 800, height: 800, name: 'a.png' }
  const fileRef = { attachmentId: 'sha256:00000002', name: 'doc.txt', bytes: 500 }
  const msgSeq = session.append('user/message', createUserMessage({
    source: { kind: 'user' },
    content: [
      { type: 'text', text: 'look' },
      { type: 'image', attachment: imgRef } as unknown as ContentBlock,
      { type: 'file', attachment: fileRef } as unknown as ContentBlock,
    ],
  }), { surfaceOp: 'append' }).seq as SessionSeqType
  const before = ctx.tokenMeter.measure(session)
  session.append('image/offload', { targets: [{ seq: msgSeq, imageIndexes: [0] }] })
  const after = ctx.tokenMeter.measure(session)
  emit(id, 1, 'route_pricing_and_image_offload', {
    before_surf: before.surfaceTokens,
    after_surf: after.surfaceTokens,
    after_lt_before: after.surfaceTokens < before.surfaceTokens,
    heuristic_same: after.nodes[0]?.heuristicTokens === before.nodes[0]?.heuristicTokens,
  })
  await ctx.fiber.dispose()

  const cfgCtx = new Context()
  new SessionProjectionRegistry(cfgCtx)
  const cfgErr = catchMsg(() => new TokenMeter(cfgCtx, { contextWindow: 100 } as never))
  const errCtx = new Context()
  new SessionProjectionRegistry(errCtx)
  const errSvc = new TokenMeter(errCtx)
  const badSess = Session.create(SessionId('tm-bad'), [], undefined, SessionLogOffset(0), [])
  badSess.append('assistant/message', {
    turn: 1,
    step: 1,
    stream: [],
    message: createMessage({
      role: 'assistant',
      content: [{ type: 'text', text: 'oops' }],
      source: { kind: 'model', provider: 'mock', model: 'm1' },
    }),
  }, { surfaceOp: 'append' })
  const e1 = catchMsg(() => errSvc.measure(badSess))
  const e2 = catchMsg(() => errSvc.measure(badSess))
  emit(id, 2, 'config_reject_and_error_replay', {
    cfg_err: cfgErr,
    e1_match: e1.includes('no matching step/start'),
    e2_match: e2.includes('no matching step/start'),
  })
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
