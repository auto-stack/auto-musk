import { Context } from '@deepseek-ai/cordis'
import * as SpillPolicy from '@deepseek-ai/dsh-spill-policy'
import { formatSpillNotice, hasSpillNotice } from './rc/packages/spill/spill-policy/src/notice.ts'
import { retainContent, type RetainableBlock } from './rc/packages/spill/spill-policy/src/retention.ts'
import { estimateContent } from '@deepseek-ai/dsh-token-meter/estimate'

function emitTrace(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ case: caseId, step, op, ...fields }))
}

const textBlk = (t: string): RetainableBlock => ({ type: 'text', text: t })
const imgBlk = (ch: string, w = 10, h = 20): RetainableBlock => ({
  type: 'image',
  attachment: {
    attachmentId: (`sha256:${ch.repeat(64)}`) as any,
    mediaType: 'image/png',
    width: w,
    height: h,
    bytes: 123,
  },
})

function makeStubStore(fail = false) {
  const saves: any[] = []
  return {
    saves,
    async saveText(input: any) {
      if (fail) throw new Error('disk full')
      saves.push(input)
      return {
        locator: `/spill/${input.suggestedName}`,
        bytes: Buffer.byteLength(input.content, 'utf8'),
        retrievalHint: 'Use the stub retrieval path.',
      }
    },
  }
}

async function runPostExecute(ctx: Context, exec: any, result: any, nextDec: any) {
  const listeners = (ctx as any)._hooks?.['tools/post-execute']
  // Drive via cordis waterfall directly
  return await (ctx as any).waterfall('tools/post-execute', exec, result, async () => nextDec)
}

async function runPtcLog(ctx: Context, dispatch: any, content: any) {
  return await (ctx as any).waterfall('tools/ptc-dispatch-log', dispatch, async () => content)
}

async function case1NoticeFormatAndParse() {
  const c = 'case_1_notice_format_and_parse'
  const ref = { locator: '/spill/out.txt' as any, retrievalHint: 'Read the file.' }
  const n0 = formatSpillNotice({ kind: 'exact', count: 42 }, ref, 0)
  const n2 = formatSpillNotice({ kind: 'exact', count: 12 }, ref, 2)
  const opaqueRef = { locator: '/spill/报告 (1).txt' as any, retrievalHint: 'Read it.\n\n(additional guidance)' }
  const nOpaque = formatSpillNotice({ kind: 'exact', count: 42 }, opaqueRef, 0)
  emitTrace(c, 1, 'format_notices', { n0, n2, nOpaque })

  emitTrace(c, 2, 'parse_notices', {
    valid0: hasSpillNotice(n0),
    validPreview: hasSpillNotice('preview\n\n' + n0),
    valid2: hasSpillNotice(n2),
    validOpaque: hasSpillNotice('preview\n\n' + nOpaque),
    badLeadingZeroImg: hasSpillNotice(n2.replace('2 images', '02 images')),
    badUnsafeImg: hasSpillNotice(n2.replace('2 images', '9007199254740992 images')),
    badLeadingZeroCount: hasSpillNotice(n0.replace('42', '0042')),
    badPrefix: hasSpillNotice('prefix' + n0),
    badTrailing: hasSpillNotice(n0 + '\nextra'),
  })
  console.log(`CASE_PASS|${c}`)
}

async function case2RetainContentMixedAndSurrogates() {
  const c = 'case_2_retain_content_mixed_and_surrogates'
  const price = (b: RetainableBlock): number => (b.type === 'text' ? b.text.length : 2)
  const rMixed = retainContent([textBlk('AA'), imgBlk('a'), textBlk('B1B2B3B4B5'), imgBlk('b'), textBlk('CC')], 12, price)
  const rMidImg = retainContent([textBlk('A'.repeat(20)), imgBlk('a'), textBlk('C'.repeat(20))], 10, price)
  const rBoundImg = retainContent([textBlk('A'), imgBlk('a'), textBlk('B')], 6, (b) => (b.type === 'image' ? 5 : price(b)))
  emitTrace(c, 1, 'retain_mixed', {
    mixedHead: rMixed.head.map((b) => (b.type === 'text' ? b.text : 'IMG')),
    mixedTail: rMixed.tail.map((b) => (b.type === 'text' ? b.text : 'IMG')),
    mixedOmittedBytes: rMixed.omittedBytes,
    mixedOmittedImages: rMixed.omittedImages,
    midHead: rMidImg.head.map((b) => (b.type === 'text' ? b.text : 'IMG')),
    midTail: rMidImg.tail.map((b) => (b.type === 'text' ? b.text : 'IMG')),
    midOmittedBytes: rMidImg.omittedBytes,
    midOmittedImages: rMidImg.omittedImages,
    boundOmittedBytes: rBoundImg.omittedBytes,
    boundOmittedImages: rBoundImg.omittedImages,
  })

  const rOverlap = retainContent([textBlk('AB'), imgBlk('a'), textBlk('CD')], 100, price)
  const rZero = retainContent([textBlk('雪'), imgBlk('a')], 0, price)
  const rSur1 = retainContent([textBlk('A😀middleZ')], 4, price)
  const rSur2 = retainContent([textBlk('A😀middle😀Z')], 5, price)
  emitTrace(c, 2, 'retain_edges_and_surrogates', {
    overlapCount: rOverlap.head.length + rOverlap.tail.length,
    overlapOmittedBytes: rOverlap.omittedBytes,
    zeroOmittedBytes: rZero.omittedBytes,
    zeroOmittedImages: rZero.omittedImages,
    sur1Head: rSur1.head.map((b) => (b.type === 'text' ? b.text : 'IMG')),
    sur1Tail: rSur1.tail.map((b) => (b.type === 'text' ? b.text : 'IMG')),
    sur1OmittedBytes: rSur1.omittedBytes,
    sur2Head: rSur2.head.map((b) => (b.type === 'text' ? b.text : 'IMG')),
    sur2Tail: rSur2.tail.map((b) => (b.type === 'text' ? b.text : 'IMG')),
    sur2OmittedBytes: rSur2.omittedBytes,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case3ConfigDisabledAndReadSkip() {
  const c = 'case_3_config_disabled_and_read_skip'
  let negErr = ''
  try {
    SpillPolicy.apply(new Context(), { maxInlineTokens: -1 })
  } catch (e: any) {
    negErr = String(e)
  }
  let fracErr = ''
  try {
    SpillPolicy.apply(new Context(), { maxInlineTokens: 1.5 })
  } catch (e: any) {
    fracErr = String(e)
  }
  emitTrace(c, 1, 'meta_and_config_errors', {
    name: SpillPolicy.name,
    inject: [...SpillPolicy.inject],
    hasConfig: SpillPolicy.Config !== undefined,
    negHasMsg: negErr.includes('non-negative integer'),
    fracHasMsg: fracErr.includes('non-negative integer'),
  })

  const ctxOff = new Context()
  const storeOff = makeStubStore()
  ctxOff.provide('spillStore' as any, storeOff as any)
  SpillPolicy.apply(ctxOff, {})
  const bigTxt = 'x'.repeat(500)
  const decOff = await runPostExecute(
    ctxOff,
    { name: 'big', callId: 'c-1', agent: { session: { header: { id: 's1' } } } },
    { content: [{ type: 'text', text: bigTxt }], isError: false },
    { kind: 'accept' },
  )

  const ctxOn = new Context()
  const storeOn = makeStubStore()
  ctxOn.provide('spillStore' as any, storeOn as any)
  SpillPolicy.apply(ctxOn, { maxInlineTokens: 10 })
  const decRead = await runPostExecute(
    ctxOn,
    { name: 'read', callId: 'c-2', agent: { session: { header: { id: 's1' } } } },
    { content: [{ type: 'text', text: bigTxt }], isError: false },
    { kind: 'accept' },
  )
  const decMixed = await runPostExecute(
    ctxOn,
    { name: 'mixed', callId: 'c-3', agent: { session: { header: { id: 's1' } } } },
    { content: [{ type: 'text', text: bigTxt }, { type: 'reasoning', text: 'why' }], isError: false },
    { kind: 'accept' },
  )
  emitTrace(c, 2, 'disabled_read_and_nonretainable', {
    offSaves: storeOff.saves.length,
    offHasContent: 'content' in decOff,
    onSaves: storeOn.saves.length,
    readHasContent: 'content' in decRead,
    mixedHasContent: 'content' in decMixed,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case4OversizedTextSpillAndFallbacks() {
  const c = 'case_4_oversized_text_spill_and_fallbacks'
  const ctx = new Context()
  const store = makeStubStore()
  const warns: string[] = []
  ctx.provide('spillStore' as any, store as any)
  ;(ctx as any).logger = { warn: (m: string) => warns.push(m) }
  SpillPolicy.apply(ctx, { maxInlineTokens: 64 })

  const body = 'HEAD'.repeat(200) + 'TAIL'.repeat(200)
  const exec = { name: 'big', callId: 'call-big', agent: { session: { header: { id: 's1' } } } }
  const dec = await runPostExecute(ctx, exec, { content: [{ type: 'text', text: body }], isError: false }, { kind: 'accept' })
  const blocks = dec.content ?? []
  const outTxt = blocks.map((b: any) => b.text).join('')
  emitTrace(c, 1, 'oversized_spill', {
    saveCount: store.saves.length,
    savedLen: store.saves[0]?.content.length ?? 0,
    suggestedName: store.saves[0]?.suggestedName ?? '',
    owner: store.saves[0]?.owner.sessionId ?? '',
    label: store.saves[0]?.source.label ?? '',
    blockCount: blocks.length,
    startsWithHead: outTxt.startsWith('HEAD'),
    hasLoc: outTxt.includes('Full formatted result stored at: /spill/big.txt'),
    hasHint: outTxt.includes('Use the stub retrieval path.'),
    withinCap: estimateContent(blocks) <= 64,
  })

  // Fallbacks: tiny cap, missing store, missing owner, failing store
  const runFallback = async (cap: number, hasStore: boolean, hasOwner: boolean, failStore: boolean, text: string) => {
    const fc = new Context()
    const ws: string[] = []
    ;(fc as any).logger = { warn: (m: string) => ws.push(m) }
    if (hasStore) fc.provide('spillStore' as any, makeStubStore(failStore) as any)
    SpillPolicy.apply(fc, { maxInlineTokens: cap })
    const fx = { name: 'big', callId: 'call-f', agent: hasOwner ? { session: { header: { id: 's1' } } } : undefined }
    const fd = await runPostExecute(fc, fx, { content: [{ type: 'text', text }], isError: false }, { kind: 'accept' })
    return { kept: !('content' in fd), warned: ws.length > 0 }
  }
  const fTiny = await runFallback(4, true, true, false, 'xxxxx')
  const fNoStore = await runFallback(10, false, true, false, body)
  const fNoOwner = await runFallback(10, true, false, false, body)
  const fFail = await runFallback(10, true, true, true, body)
  emitTrace(c, 2, 'fallbacks', {
    tinyKept: fTiny.kept,
    tinyWarned: fTiny.warned,
    noStoreKept: fNoStore.kept,
    noStoreWarned: fNoStore.warned,
    noOwnerKept: fNoOwner.kept,
    noOwnerWarned: fNoOwner.warned,
    failKept: fFail.kept,
    failWarned: fFail.warned,
  })
  console.log(`CASE_PASS|${c}`)
}

async function case5ImagesAndPtcDispatchLog() {
  const c = 'case_5_images_and_ptc_dispatch_log'
  const ctx = new Context()
  const store = makeStubStore()
  ctx.provide('spillStore' as any, store as any)
  ;(ctx as any).logger = { warn() {} }
  ctx.provide('attachments' as any, { imageHostPath: (ref: any) => `/host/${ref.attachmentId.slice(7, 15)}.png` } as any)
  ctx.provide('fs' as any, { processPathFromHostPath: (p: string) => `/proc${p}` } as any)
  ctx.provide('llm' as any, {
    imageRequestPricing: (prov: string, model: string) => {
      if (prov === 'p' && model === 'm') {
        return {
          priceImages: (imgs: any[]) => imgs.map(() => ({ visualTokens: 200, text: 'imgdesc' })),
        }
      }
      return undefined
    },
  } as any)
  SpillPolicy.apply(ctx, { maxInlineTokens: 80 })

  const img = imgBlk('a', 64, 32)
  const ptcExec = {
    name: 'shot',
    callId: 'call-shot',
    parent: { name: 'run_code' },
    agent: {
      options: { provider: 'p', model: 'm' },
      session: {
        header: { id: 's-img' },
        requestHeader: () => ({ config: { provider: 'p', model: 'm' } }),
      },
    },
  }
  const decImg = await runPostExecute(
    ctx,
    ptcExec,
    { content: [textBlk('before'), img, textBlk('after')], isError: false },
    { kind: 'accept' },
  )
  const savedImg = store.saves[0]?.content ?? ''
  const extra = decImg.additionalContexts ?? []
  emitTrace(c, 1, 'ptc_image_spill', {
    saveCount: store.saves.length,
    savedHasImageMarker: savedImg.includes('[Image: "/proc/host/aaaaaaaa.png"; image/png; 64x32. Use read_image to view it.]'),
    label: store.saves[0]?.source.label ?? '',
    hasExtraCtx: extra.length === 1,
    extraSourceKind: extra[0]?.source?.kind ?? '',
    keptImage: decImg.content.some((b: any) => b.type === 'image'),
  })

  // Text-only PTC child skips post-execute and spills via ptc-dispatch-log
  const bigTxt = 'D'.repeat(800)
  const decTextPtc = await runPostExecute(
    ctx,
    { name: 'huge', callId: 'c-p', parent: { name: 'run_code' }, agent: { session: { header: { id: 's-img' } } } },
    { content: [textBlk(bigTxt)], isError: false },
    { kind: 'accept' },
  )
  const logged = await runPtcLog(
    ctx,
    {
      exec: { name: 'run_code', callId: 'parent-1', agent: { session: { header: { id: 's-img' } } } },
      name: 'huge',
      subCallId: 'parent-1:ptc:1',
    },
    [textBlk(bigTxt)],
  )
  emitTrace(c, 2, 'ptc_dispatch_log_spill', {
    postExecSkipped: !('content' in decTextPtc),
    saveCount: store.saves.length,
    logSaveCallId: store.saves[1]?.source.callId ?? '',
    logSaveLabel: store.saves[1]?.source.label ?? '',
    loggedWithinCap: estimateContent(logged) <= 80,
    loggedHasLoc: logged.map((b: any) => b.text).join('').includes('/spill/huge.txt'),
  })
  console.log(`CASE_PASS|${c}`)
}

async function main() {
  await case1NoticeFormatAndParse()
  await case2RetainContentMixedAndSurrogates()
  await case3ConfigDisabledAndReadSkip()
  await case4OversizedTextSpillAndFallbacks()
  await case5ImagesAndPtcDispatchLog()
  console.log('ALL_SPEC_PASS|5')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
