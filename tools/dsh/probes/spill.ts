import { Context } from '@deepseek-ai/cordis'
import { ToolCallId } from '@deepseek-ai/dsh-llm'
import { SessionId } from '@deepseek-ai/dsh-session'
import { SpillLocator, SpillStore } from '@deepseek-ai/dsh-spill'
import type { SaveTextSpill, SpillRef } from '@deepseek-ai/dsh-spill'

function emit(case_id: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ case: case_id, step, op, ...payload }))
}

class StubStore extends SpillStore {
  last: SaveTextSpill | undefined

  async saveText(input: SaveTextSpill): Promise<SpillRef> {
    this.last = input
    return {
      locator: SpillLocator(`/stub/${input.suggestedName}`),
      bytes: Buffer.byteLength(input.content, 'utf8'),
      retrievalHint: 'Use the stub reader.',
    }
  }
}

function makeRequest(content: string): SaveTextSpill {
  return {
    owner: { sessionId: SessionId('s1') },
    source: { kind: 'tool', toolName: 'web_fetch', callId: ToolCallId('c1'), label: 'result' },
    suggestedName: 'web_fetch.txt',
    content,
  }
}

function case1(): void {
  const id = 'case_1_v01_spill_locator_brand'
  emit(id, 1, 'brand', {
    loc: SpillLocator('/tmp/spill-1.txt'),
    toolKind: 'tool',
    refKind: 'session-reference',
    ctorName: SpillStore.name,
  })
  emit(id, 2, 'opaque', {
    loc2: SpillLocator('dsh://spill/abc'),
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_register_and_save_text'
  const ctx = new Context()
  const fiber = await ctx.plugin(StubStore)
  const r = await ctx.spillStore.saveText(makeRequest('hello'))
  const last = (ctx.spillStore as StubStore).last
  emit(id, 1, 'save_ref', { locator: r.locator, bytes: r.bytes, hint: r.retrievalHint })
  emit(id, 2, 'last_input', { content: last?.content, isInst: ctx.spillStore instanceof StubStore })
  await fiber.dispose()
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_reject_duplicate_service'
  const ctx = new Context()
  const f1 = await ctx.plugin(StubStore)
  let rej = false
  try {
    await ctx.plugin(StubStore)
  } catch {
    rej = true
  }
  emit(id, 1, 'dup_check', { rejected: rej })
  emit(id, 2, 'first_kept', { stillMounted: ctx.get('spillStore') !== undefined })
  await f1.dispose()
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_dispose_releases_service'
  const ctx = new Context()
  const fiber = await ctx.plugin(StubStore)
  emit(id, 1, 'before_dispose', {
    mounted: ctx.get('spillStore') !== undefined,
    isInst: ctx.spillStore instanceof StubStore,
  })
  await fiber.dispose()
  emit(id, 2, 'after_dispose', { mountedAfter: ctx.get('spillStore') !== undefined })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
