import { Context } from '@deepseek-ai/cordis'
import * as SessionStatsPlugin from '@deepseek-ai/dsh-session-stats'
import { sessionStatsProjectionDefinition } from './rc/packages/session/session-stats/src/projection.ts'

function emitTrace(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ case: caseId, step, op, ...fields }))
}

function at(time: number, type: string, data: any) {
  return { type, seq: time, time, data }
}

function fold(events: any[]) {
  let state = sessionStatsProjectionDefinition.init()
  for (const ev of events) {
    state = sessionStatsProjectionDefinition.apply(state, ev)
  }
  return sessionStatsProjectionDefinition.wire.view(state)
}

async function case1SchemaValidation() {
  const c = 'case_1_schema_validation'
  const def = sessionStatsProjectionDefinition
  const initSt = def.init()
  const okState = def.stateSchema.safeParse(initSt).success
  const badExtra = def.stateSchema.safeParse({ ...initSt, extra: 1 }).success
  const badNeg = def.stateSchema.safeParse({ ...initSt, llmMs: -1 }).success
  const badNonInt = def.stateSchema.safeParse({ ...initSt, turns: 1.5 }).success
  const badPending = def.stateSchema.safeParse({ ...initSt, pendingCalls: { a: -5 } }).success
  emitTrace(c, 1, 'state_schema', { okState, badExtra, badNeg, badNonInt, badPending })

  const view = def.wire.view(initSt)
  const okView = def.wire.viewSchema.safeParse(view).success
  const badViewExtra = def.wire.viewSchema.safeParse({ ...view, lastTurn: null }).success
  emitTrace(c, 2, 'view_schema', {
    key: def.key,
    stateVersion: def.stateVersion,
    summary: def.wire.summary,
    okView,
    badViewExtra,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case2StepTurnRetryTtftDecode() {
  const c = 'case_2_step_turn_retry_ttft_decode'
  const v1 = fold([
    at(1000, 'step/start', { turn: 1, step: 1 }),
    at(4800, 'assistant/message', {
      turn: 1, step: 1,
      stream: [{ type: 'chunk', time: 1800, chunk: { type: 'text-delta', index: 0, text: 'a' } }],
      usage: { inputTokens: 10, outputTokens: 60 },
    }),
    at(4900, 'step/end', { turn: 1, step: 1 }),
  ])
  emitTrace(c, 1, 'single_full_step', v1)

  const v2 = fold([
    at(1000, 'step/start', { turn: 1, step: 1 }),
    at(1100, 'assistant/attempt', {
      turn: 1, step: 1,
      stream: [{ type: 'chunk', time: 1100, chunk: { type: 'text-delta', index: 0, text: '' } }],
    }),
    at(2000, 'assistant/attempt', {
      turn: 1, step: 1,
      stream: [{ type: 'chunk', time: 1200, chunk: { type: 'reasoning-delta', index: 0, text: 'x' } }],
    }),
    at(2500, 'assistant/attempt', {
      turn: 1, step: 1,
      stream: [{ type: 'chunk', time: 1500, chunk: { type: 'text-delta', index: 0, text: 'later' } }],
    }),
    at(2000, 'llm/retry', { turn: 1, step: 1 }),
    at(5000, 'assistant/message', {
      turn: 1, step: 1,
      stream: [{ type: 'chunk', time: 3000, chunk: { type: 'text-delta', index: 0, text: 'y' } }],
    }),
    at(5100, 'step/end', { turn: 1, step: 1 }),
    at(5200, 'step/start', { turn: 1, step: 2 }),
    at(5300, 'step/end', { turn: 1, step: 2 }),
    at(5400, 'step/start', { turn: 2, step: 1 }),
    at(5500, 'step/end', { turn: 2, step: 1 }),
  ])
  emitTrace(c, 2, 'retry_and_multi_turn', v2)
  console.log(`CASE_PASS|${c}`)
}

async function case3ToolPairingAndProtoSafety() {
  const c = 'case_3_tool_pairing_and_proto_safety'
  const res = (callId: string) => ({ turn: 1, step: 1, message: { source: { kind: 'tool', callId } } })
  const v1 = fold([
    at(1000, 'step/start', { turn: 1, step: 1 }),
    at(1100, 'tool/call', { turn: 1, step: 1, callId: 'a', name: 'read', arguments: '{}' }),
    at(1200, 'tool/call', { turn: 1, step: 1, callId: 'b', name: 'read', arguments: '{}' }),
    at(4200, 'tool/result', res('b')),
    at(1600, 'tool/result', res('a')),
    at(5000, 'tool/result', res('ghost')),
    at(5100, 'step/end', { turn: 1, step: 1 }),
  ])
  emitTrace(c, 1, 'out_of_order_pairing', v1)

  const v2 = fold([
    at(1000, 'step/start', { turn: 1, step: 1 }),
    at(1500, 'tool/result', res('toString')),
    at(1100, 'tool/call', { turn: 1, step: 1, callId: 'constructor', name: 'read', arguments: '{}' }),
    at(1600, 'tool/result', res('constructor')),
    at(1700, 'tool/call', { turn: 1, step: 1, callId: 'orphan', name: 'read', arguments: '{}' }),
    at(2000, 'step/end', { turn: 1, step: 1 }),
    at(2100, 'turn/end', { turn: 1, reason: { kind: 'aborted' } }),
    at(9000, 'tool/result', res('orphan')),
  ])
  emitTrace(c, 2, 'proto_key_and_prune', v2)
  console.log(`CASE_PASS|${c}`)
}

async function case4IdentityAndEdgeIsolation() {
  const c = 'case_4_identity_and_edge_isolation'
  const def = sessionStatsProjectionDefinition
  const s0 = def.init()
  const sameUnrelated = def.apply(s0, at(1, 'user/message', { content: [] })) === s0
  const sameEmptyTurnEnd = def.apply(s0, at(2, 'turn/end', { turn: 1 })) === s0
  const s1 = def.apply(s0, at(1000, 'step/start', { turn: 1, step: 1 }))
  const s2 = def.apply(s1, at(2000, 'assistant/message', {
    turn: 1, step: 1,
    stream: [{ type: 'chunk', time: 1400, chunk: { type: 'text-delta', index: 0, text: 'a' } }],
    usage: { inputTokens: 1, outputTokens: -5 },
  }))
  const sameDupMsg = def.apply(s2, at(2050, 'assistant/message', { turn: 1, step: 1, stream: [] })) === s2
  emitTrace(c, 1, 'identity_and_invalid_usage', {
    sameUnrelated,
    sameEmptyTurnEnd,
    sameDupMsg,
    ...def.wire.view(s2),
  })

  const vSkew = fold([
    at(2000, 'step/start', { turn: 1, step: 1 }),
    at(1000, 'assistant/message', { turn: 1, step: 1, stream: [] }),
    at(2100, 'step/end', { turn: 1, step: 1 }),
  ])
  emitTrace(c, 2, 'clock_skew_clamp', vSkew)
  console.log(`CASE_PASS|${c}`)
}

async function case5PluginApplyRegistration() {
  const c = 'case_5_plugin_apply_registration'
  const registered: any[] = []
  const ctx = new Context()
  ctx.provide('sessionProjections' as any, {
    register: async (def: any) => { registered.push(def) },
  } as any)
  await SessionStatsPlugin.apply(ctx)
  emitTrace(c, 1, 'plugin_meta', {
    name: SessionStatsPlugin.name,
    inject: [...SessionStatsPlugin.inject],
    registeredCount: registered.length,
    registeredKey: registered[0]?.key ?? '',
  })
  emitTrace(c, 2, 'registered_def', {
    stateVersion: registered[0]?.stateVersion ?? 0,
    summary: registered[0]?.wire?.summary ?? true,
  })
  console.log(`CASE_PASS|${c}`)
}

async function main() {
  await case1SchemaValidation()
  await case2StepTurnRetryTtftDecode()
  await case3ToolPairingAndProtoSafety()
  await case4IdentityAndEdgeIsolation()
  await case5PluginApplyRegistration()
  console.log('ALL_SPEC_PASS|5')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
