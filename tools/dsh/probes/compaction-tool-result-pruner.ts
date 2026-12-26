import { Context } from './rc/vendor/cordis/src/index.ts'
import ToolResultPruner, {
  DEFAULTS,
  PRUNE_MARKER,
  codePointLength,
  resolveConfig,
  type ToolResultPruneConfig,
} from './rc/packages/compaction/compaction-tool-result-pruner/src/index.ts'

const SMALL: ToolResultPruneConfig = { thresholdChars: 50, headChars: 4, tailChars: 3 }

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function captureErr(fn: () => unknown): string {
  try {
    fn()
    return ''
  } catch (e: unknown) {
    return e instanceof Error ? e.message : String(e)
  }
}

function makeFakeSession(): { session: any; events: any[]; surface: number[] } {
  const events: any[] = []
  const surface: number[] = []
  const session: any = {
    surface: { nodes: surface },
    eventAt(seq: number) { return events[seq] },
    deriveEventMessage(event: any) { return event.data.message },
    append(type: string, data: any, opts?: any) {
      const seq = events.length
      const ev = { seq, type, data, ...(opts ?? {}) }
      events.push(ev)
      if (opts?.surfaceOp === 'append') {
        surface.push(seq)
      } else if (opts?.surfaceOp?.op === 'replace') {
        const idx = surface.indexOf(opts.surfaceOp.startSeq)
        if (idx >= 0) surface[idx] = seq
      }
      return ev
    },
  }
  return { session, events, surface }
}

function makeMeter(): any {
  return {
    estimateMessage(msg: any): number {
      let n = 0
      for (const b of msg.content) {
        if (b.type === 'text') n += codePointLength(b.text)
      }
      return n
    },
  }
}

function case1(): void {
  const id = 'case_1_config_defaults_and_validation'
  const raw = { thresholdChars: 100, headChars: 20, tailChars: 10 }
  const resolved = resolveConfig(raw)
  raw.headChars = 1
  emit(id, 1, 'defaults_and_immutability', {
    defaults: DEFAULTS,
    defaults_frozen: Object.isFrozen(DEFAULTS),
    resolved,
    resolved_frozen: Object.isFrozen(resolved),
    marker_len: codePointLength(PRUNE_MARKER),
  })
  emit(id, 2, 'validation_errors', {
    zero_threshold: captureErr(() => resolveConfig({ thresholdChars: 0 })).includes('positive integer'),
    neg_head: captureErr(() => resolveConfig({ headChars: -1 })).includes('non-negative integer'),
    float_tail: captureErr(() => resolveConfig({ tailChars: 1.5 })).includes('non-negative integer'),
    budget_over: captureErr(() => resolveConfig({ thresholdChars: 50, headChars: 20, tailChars: 20 })).includes('headChars + marker + tailChars'),
    unknown_key: captureErr(() => resolveConfig({ maxChars: 10 } as any)).includes('unknown key "maxChars"'),
  })
  console.log(`CASE_PASS|${id}`)
}

function case2(): void {
  const id = 'case_2_codepoints_emoji_and_rich_blocks'
  const ctx = new Context() as any
  ctx.provide('tokenMeter', makeMeter())
  const pruner = new ToolResultPruner(ctx, SMALL)
  const shortBlocks = [
    { type: 'text', text: 'a😀b' },
    { type: 'reasoning', text: 'ignored' },
  ]
  const exactBlocks = [{ type: 'text', text: 'x'.repeat(50) }]
  const emojiBlocks = [{ type: 'text', text: '😀'.repeat(60) }]
  const emojiPruned = pruner.pruneContent(emojiBlocks as any)
  emit(id, 1, 'measure_boundary_and_emoji', {
    short_len: pruner.measureContent(shortBlocks as any),
    short_pruned: pruner.pruneContent(shortBlocks as any),
    exact_len: pruner.measureContent(exactBlocks as any),
    exact_pruned: pruner.pruneContent(exactBlocks as any),
    emoji_before: pruner.measureContent(emojiBlocks as any),
    emoji_after: pruner.measureContent(emojiPruned!),
    emoji_text: (emojiPruned![0] as any).text,
    emoji_has_fffd: (emojiPruned![0] as any).text.includes('\uFFFD'),
  })

  const reasoning = { type: 'reasoning', text: 'private-rich-block' }
  const nestedCall = { type: 'tool-call', id: 'nested', name: 'nested', arguments: '{}' }
  const mixed = pruner.pruneContent([
    { type: 'text', text: 'A'.repeat(40) },
    reasoning,
    { type: 'text', text: 'B'.repeat(30) },
    nestedCall,
    { type: 'text', text: 'C'.repeat(30) },
  ] as any)
  const zctx = new Context() as any
  zctx.provide('tokenMeter', makeMeter())
  const zeroPruner = new ToolResultPruner(zctx, {
    thresholdChars: codePointLength(PRUNE_MARKER),
    headChars: 0,
    tailChars: 0,
  })
  const zeroRes = zeroPruner.pruneContent([{ type: 'text', text: 'x'.repeat(100) }] as any)
  emit(id, 2, 'rich_blocks_and_zero_head_tail', {
    mixed_len: mixed!.length,
    mixed_types: mixed!.map((b: any) => b.type),
    mixed_0: (mixed![0] as any).text,
    mixed_3: (mixed![3] as any).text,
    zero_text: (zeroRes![0] as any).text,
    zero_after: zeroPruner.measureContent(zeroRes!),
  })
  console.log(`CASE_PASS|${id}`)
}

function case3(): void {
  const id = 'case_3_session_prune_shadow_price_and_idempotence'
  const ctx = new Context() as any
  ctx.provide('tokenMeter', makeMeter())
  const pruner = new ToolResultPruner(ctx, SMALL)
  const { session, events, surface } = makeFakeSession()
  const seqA = session.append('tool/result', {
    turn: 1, step: 1, isError: true, error: { code: 'EXIT_1' }, extra: { k: 'v' },
    message: { role: 'tool', toolCallId: 'a', source: { kind: 'tool', callId: 'a' }, content: [{ type: 'text', text: 'A'.repeat(100) }] },
  }, { surfaceOp: 'append' }).seq
  session.append('tool/result', {
    turn: 2, step: 1,
    message: { role: 'tool', toolCallId: 'b', source: { kind: 'tool', callId: 'b' }, content: [{ type: 'text', text: 'short' }] },
  }, { surfaceOp: 'append' })
  const seqC = session.append('tool/result', {
    turn: 3, step: 1,
    message: { role: 'tool', toolCallId: 'c', source: { kind: 'tool', callId: 'c' }, content: [{ type: 'text', text: 'C'.repeat(80) }] },
  }, { surfaceOp: 'append' }).seq

  const first = pruner.pruneSession(session)
  const pruneEv = events[first.pruned[0]!.replacementSeq - 1]
  const repEv = events[first.pruned[0]!.replacementSeq]
  emit(id, 1, 'first_pass_and_shadow_price', {
    call_ids: first.pruned.map((p) => p.callId),
    chars_before: first.pruned.map((p) => p.charsBefore),
    chars_after: first.pruned.map((p) => p.charsAfter),
    chars_removed: first.charsRemoved,
    shadow_type: pruneEv.type,
    shadow_range: pruneEv.data.shadowedRange,
    shadow_seqs: pruneEv.data.shadowedSeqs,
    shadow_tokens: pruneEv.data.shadowedTokenCount,
    rep_surface_op: repEv.surfaceOp,
    rep_source_seqs: repEv.sourceEventSeqs,
    rep_extra: repEv.data.extra,
    rep_msg_frozen: Object.isFrozen(repEv.data.message),
    surface_has_orig_a: surface.includes(seqA),
    surface_has_orig_c: surface.includes(seqC),
  })

  const second = pruner.pruneSession(session)
  emit(id, 2, 'second_pass_converged', {
    second_pruned_len: second.pruned.length,
    second_chars_removed: second.charsRemoved,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_plugin_mount_and_config_schema'
  const ctx = new Context() as any
  ctx.provide('tokenMeter', makeMeter())
  await ctx.plugin(ToolResultPruner, { thresholdChars: 100, headChars: 20, tailChars: 10 })
  emit(id, 1, 'mounted_config', {
    mounted: ctx.toolResultPruner !== undefined,
    config: ctx.toolResultPruner.config,
    config_frozen: Object.isFrozen(ctx.toolResultPruner.config),
    inject: ToolResultPruner.inject,
  })

  const ctx2 = new Context() as any
  ctx2.provide('tokenMeter', makeMeter())
  let staleErr = ''
  try {
    await ctx2.plugin(ToolResultPruner, { maxChars: 100 } as any)
  } catch (e: unknown) {
    staleErr = e instanceof Error ? e.message : String(e)
  }
  emit(id, 2, 'stale_config_rejected', {
    mentions_unknown_key: staleErr.includes('unknown key "maxChars"'),
  })
  await ctx.fiber.dispose()
  await ctx2.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  case1()
  case2()
  case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

void main()
