import { Context } from '@deepseek-ai/cordis'
import CompactionEngine, {
  CompactionId,
  ManualCompactionError,
  compactCheckpointSource,
  isCompactCheckpointSource,
  toolPairingBalancedAfter,
  toolPairingBalancedBefore,
} from '@deepseek-ai/dsh-compaction'
import type { CompactionAgentContext, CompactionResult, CompactionTrigger, ManualCompactAgentContext } from '@deepseek-ai/dsh-compaction'
import { createMessage, createToolResultMessage, createUserMessage, ToolCallId } from '@deepseek-ai/dsh-llm'
import type { Session, SessionEvent, SessionSeq as SessionSeqType } from '@deepseek-ai/dsh-session'
import { SessionSeq } from '@deepseek-ai/dsh-session'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

async function settle(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

function captureErr(fn: () => unknown): { name: string; msg: string } {
  try {
    fn()
    return { name: 'NONE', msg: '' }
  } catch (e: unknown) {
    const err = e as { name?: unknown; message?: unknown }
    return { name: String(err?.name ?? 'Error'), msg: String(err?.message ?? String(e)) }
  }
}

function makeFakeSession(events: SessionEvent[], nodes: SessionSeqType[], replaceGeneration = 0): { session: Session; reads: () => number; setNodes: (next: SessionSeqType[], gen?: number) => void } {
  let readCount = 0
  let curNodes = [...nodes]
  let curGen = replaceGeneration
  const session = {
    eventAt(seq: number) {
      readCount += 1
      return events.find(e => e.seq === seq)
    },
    surface: {
      get nodes() { return curNodes },
      get replaceGeneration() { return curGen },
    },
  } as unknown as Session
  return {
    session,
    reads: () => readCount,
    setNodes: (next, gen) => {
      curNodes = [...next]
      if (gen !== undefined) curGen = gen
    },
  }
}

class StubCompactionEngine extends CompactionEngine {
  async compactIfNeeded(_a: CompactionAgentContext, _t: CompactionTrigger, _s: AbortSignal): Promise<CompactionResult | null> { return null }
  async compactNow(_a: ManualCompactAgentContext, _s: AbortSignal): Promise<CompactionResult | null> { return null }
  async compactRegion(): Promise<CompactionResult> { throw new Error('unused') }
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_brand_checkpoint_and_error'
  const cid = CompactionId('cmp-42')
  const src1 = compactCheckpointSource(cid)
  const src2 = compactCheckpointSource(cid, 'cmd-7' as never)
  const cause = new Error('disk full')
  const err = new ManualCompactionError('persistence', 'save failed', { cause })
  trace(c, 1, 'checkpoint_sources_and_frozen', {
    cid,
    src1,
    src1Frozen: Object.isFrozen(src1),
    src2,
    isCp1: isCompactCheckpointSource(src1),
    isCpUser: isCompactCheckpointSource({ kind: 'user' }),
  })
  trace(c, 2, 'manual_compaction_error', {
    name: err.name,
    code: err.code,
    msg: err.message,
    causeSame: err.cause === cause,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_tool_pairing_multi_and_neutral'
  const events: SessionEvent[] = [
    { type: 'user/message', seq: SessionSeq(0), time: 0, data: createUserMessage({ content: [{ type: 'text', text: 'hi' }], source: { kind: 'user' } }), surfaceOp: 'append' },
    { type: 'assistant/message', seq: SessionSeq(1), time: 1, data: { stream: [], turn: 1, step: 1, message: createMessage({ role: 'assistant', content: [{ type: 'tool-call', id: ToolCallId('c1'), name: 'a', arguments: '{}' }, { type: 'tool-call', id: ToolCallId('c2'), name: 'b', arguments: '{}' }], source: { kind: 'model', provider: 'm', model: 'm' } }) }, surfaceOp: 'append' },
    { type: 'tool/result', seq: SessionSeq(2), time: 2, data: { turn: 1, step: 1, message: createToolResultMessage({ callId: ToolCallId('c1'), content: [], isError: false }) }, surfaceOp: 'append' },
    { type: 'user/message', seq: SessionSeq(3), time: 3, data: createUserMessage({ content: [{ type: 'text', text: 'neutral' }], source: { kind: 'user' } }), surfaceOp: 'append' },
    { type: 'tool/result', seq: SessionSeq(4), time: 4, data: { turn: 1, step: 1, message: createToolResultMessage({ callId: ToolCallId('c2'), content: [], isError: false }) }, surfaceOp: 'append' },
  ]
  const fake = makeFakeSession(events, [SessionSeq(0), SessionSeq(1), SessionSeq(2), SessionSeq(3), SessionSeq(4)])
  trace(c, 1, 'before_cuts', {
    cuts: [0, 1, 2, 3, 4].map(s => toolPairingBalancedBefore(fake.session, SessionSeq(s))),
    readsAfterFirstPass: fake.reads(),
  })
  trace(c, 2, 'after_cuts_cached', {
    cuts: [0, 1, 2, 3, 4].map(s => toolPairingBalancedAfter(fake.session, SessionSeq(s))),
    readsAfterCachedPass: fake.reads(),
  })
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_cache_replace_and_corrupt'
  const events: SessionEvent[] = [
    { type: 'user/message', seq: SessionSeq(0), time: 0, data: createUserMessage({ content: [], source: { kind: 'user' } }), surfaceOp: 'append' },
    { type: 'user/message', seq: SessionSeq(1), time: 1, data: createUserMessage({ content: [], source: { kind: 'user' } }), surfaceOp: 'append' },
    { type: 'tool/result', seq: SessionSeq(2), time: 2, data: { turn: 1, step: 1, message: createToolResultMessage({ callId: ToolCallId('orphan'), content: [], isError: false }) }, surfaceOp: 'append' },
    { type: 'user/message', seq: SessionSeq(3), time: 3, data: createUserMessage({ content: [], source: { kind: 'user' } }), surfaceOp: 'append' },
  ]
  const fake = makeFakeSession(events, [SessionSeq(0)])
  const b0 = toolPairingBalancedAfter(fake.session, SessionSeq(0))
  fake.setNodes([SessionSeq(0), SessionSeq(1)])
  const b1 = toolPairingBalancedAfter(fake.session, SessionSeq(1))
  const readsBeforeOrphan = fake.reads()
  fake.setNodes([SessionSeq(0), SessionSeq(1), SessionSeq(2)])
  const orphanErr1 = captureErr(() => toolPairingBalancedAfter(fake.session, SessionSeq(2)))
  const orphanErr2 = captureErr(() => toolPairingBalancedAfter(fake.session, SessionSeq(2)))
  trace(c, 1, 'incremental_and_atomic_orphan_reject', {
    b0, b1, readsBeforeOrphan, orphanErr1, orphanErr2,
  })

  fake.setNodes([SessionSeq(0), SessionSeq(3)], 1)
  const b3 = toolPairingBalancedAfter(fake.session, SessionSeq(3))
  const removedErr = captureErr(() => toolPairingBalancedAfter(fake.session, SessionSeq(1)))
  const missFake = makeFakeSession([events[0]!], [SessionSeq(1)])
  const missErr = captureErr(() => toolPairingBalancedBefore(missFake.session, SessionSeq(1)))
  trace(c, 2, 'rebuild_on_replace_and_missing_seq', {
    b3, removedErr, missErr,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_service_registration_and_dispose'
  const ctx = new Context()
  const fiber = await ctx.plugin(StubCompactionEngine)
  await settle()
  const mountedBefore = ctx.get('compaction') !== undefined
  const res = await ctx.compaction.compactIfNeeded({ session: {} as Session, options: {} }, 'pressure', new AbortController().signal)
  trace(c, 1, 'mounts_and_calls_contract', {
    mountedBefore,
    compactIfNeededIsNull: res === null,
  })
  await fiber.dispose()
  await settle()
  trace(c, 2, 'disposes_service', {
    mountedAfter: ctx.get('compaction') !== undefined,
  })
  console.log(`CASE_PASS|${c}`)
}

await case1()
await case2()
await case3()
await case4()
console.log('ALL_SPEC_PASS|4')
