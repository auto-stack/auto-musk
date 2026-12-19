import assert from 'node:assert/strict'
import {
  assembleAssistantStream,
  AssistantStreamAccumulator,
  assistantStreamChunks,
  assistantStreamFirstTokenTime,
  assistantStreamHasVisibleContent,
  assistantStreamHasVisibleText,
  BlockAssembler,
  boundContextSummary,
  chunkHasVisibleText,
  CONTEXT_SUMMARY_MAX_CHARS,
  contentHasFile,
  contentHasImage,
  createAssistantMessage,
  createDeveloperMessage,
  createSystemMessage,
  createToolResultMessage,
  createUserMessage,
  expandAssistantStream,
  fileHandleText,
  freezeMessage,
  isTokenDelta,
  isVisibleChunk,
  joinAssistantStreamText,
  lastAssistantStreamChunk,
  offloadedImageText,
  projectFilesToText,
  projectImagesForTextModel,
  projectOffloadedImages,
  projectToolUpdates,
  requestImageHandleText,
  requiredImageOffload,
  resolveImageAttachmentAccess,
  runFirstTokenTime,
  runFirstVisibleTime,
  textOnlyImageText,
  ToolCallId,
  MessageId,
  type AssistantStreamRecord,
  type AssistantStreamRun,
  type StreamChunk,
  type ToolSchema,
} from '@deepseek-ai/dsh-llm'
import type { FileAttachmentRef, ImageAttachmentRef } from '@deepseek-ai/dsh-attachment'

const rawStdoutLog = console.log.bind(console)

function trace(c: string, step: number, op: string, payload: Record<string, unknown>): void {
  rawStdoutLog(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string): void {
  rawStdoutLog(`CASE_PASS|${c}`)
}

function errMsg(fn: () => unknown): string {
  try {
    fn()
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
  assert.fail('expected call to throw')
}

function case1(): void {
  const c = 'case_1_v01_message_construction_freeze_and_summary'
  const shortSum = 'short summary'
  const exactSum = 'a'.repeat(CONTEXT_SUMMARY_MAX_CHARS)
  const overSum = 'b'.repeat(CONTEXT_SUMMARY_MAX_CHARS + 5)
  const orig = { role: 'user' as const, id: MessageId('m-fixed'), content: [{ type: 'text' as const, text: 'hi' }], source: { kind: 'user' as const } }
  const frozen = freezeMessage(orig)
  orig.content[0]!.text = 'mutated'
  trace(c, 1, 'summary_and_freeze', {
    maxChars: CONTEXT_SUMMARY_MAX_CHARS,
    shortOut: boundContextSummary(shortSum),
    exactLen: boundContextSummary(exactSum).length,
    overLen: boundContextSummary(overSum).length,
    overEndsEllipsis: boundContextSummary(overSum).endsWith('…'),
    frozenPreserved: frozen.id === 'm-fixed' && frozen.content[0]!.type === 'text' && frozen.content[0]!.text === 'hi' && Object.isFrozen(frozen),
  })

  const sysEmpty = createSystemMessage('')
  const sysText = createSystemMessage('You are helpful.')
  const devMsg = createDeveloperMessage({ content: [{ type: 'text', text: 'note' }], source: { kind: 'user' } })
  const usrMsg = createUserMessage({ content: [{ type: 'text', text: 'hello' }], source: { kind: 'user' } })
  const astMsg = createAssistantMessage({
    content: [{ type: 'text', text: 'world' }],
    source: { provider: 'deepseek', model: 'deepseek-chat', replayState: { response: { ok: true } } },
  })
  const toolMsg = createToolResultMessage({
    callId: ToolCallId('tc-1'),
    content: [{ type: 'text', text: 'result' }],
    isError: true,
  })
  const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
  trace(c, 2, 'message_constructors', {
    sysEmptyLen: sysEmpty.content.length,
    sysEmptyRole: sysEmpty.role,
    sysEmptySrcKind: sysEmpty.source.kind,
    sysTextLen: sysText.content.length,
    devRole: devMsg.role,
    usrRole: usrMsg.role,
    astRole: astMsg.role,
    astSrcKind: astMsg.source.kind,
    astProvider: astMsg.source.provider,
    toolRole: toolMsg.role,
    toolCallId: toolMsg.toolCallId,
    toolIsError: toolMsg.isError,
    allUuidV4: [sysEmpty, sysText, devMsg, usrMsg, astMsg, toolMsg].every(m => uuidRe.test(m.id)),
    allFrozen: [sysEmpty, sysText, devMsg, usrMsg, astMsg, toolMsg].every(m => Object.isFrozen(m)),
  })
  casePass(c)
}

function case2(): void {
  const c = 'case_2_v02_content_image_file_and_tool_projections'
  const imgRef: ImageAttachmentRef = {
    attachmentId: 'sha256:abcdef1234567890' as ImageAttachmentRef['attachmentId'],
    mediaType: 'image/png',
    width: 640,
    height: 480,
    bytes: 1200,
    name: 'pic.png',
  }
  const fileRef: FileAttachmentRef = {
    attachmentId: 'sha256:1122334455667788' as FileAttachmentRef['attachmentId'],
    mediaType: 'text/plain',
    bytes: 42,
    name: 'notes.txt',
  }
  const store = {
    imageHostPath: (r: ImageAttachmentRef) => r.bytes > 0 ? '/host/pic.png' : undefined,
  }
  const access = resolveImageAttachmentAccess(store as never, p => `/sandbox${p}`, imgRef)
  const accessMiss = resolveImageAttachmentAccess(store as never, () => undefined, imgRef)

  const imgMsg = {
    id: MessageId('m-img'),
    role: 'user' as const,
    source: { kind: 'user' as const },
    content: [
      { type: 'image' as const, attachment: imgRef },
      { type: 'image' as const, attachment: imgRef, offloaded: true as const },
    ],
  }
  const fileMsg = {
    role: 'user' as const,
    content: [{ type: 'file' as const, attachment: fileRef }],
  }
  const plainMsg = {
    id: MessageId('m-plain'),
    role: 'user' as const,
    source: { kind: 'user' as const },
    content: [{ type: 'text' as const, text: 'plain' }],
  }

  const projFiles = projectFilesToText([plainMsg, fileMsg], () => '/ro/notes.txt')
  const projFilesNone = projectFilesToText([plainMsg], () => '/ro/notes.txt')
  const projOff = projectOffloadedImages([plainMsg, imgMsg], r => `OFF:${r.name}`)
  const projText = projectImagesForTextModel([plainMsg, imgMsg])
  const offloadCount = requiredImageOffload(
    [imgMsg, imgMsg],
    { representation: 'base64', maxImages: 1, maxBytes: 10000, countQuantum: 1, byteQuantum: 1 },
    () => 300,
  )
  const offloadUnbounded = requiredImageOffload(
    [imgMsg],
    { representation: 'base64' },
    () => 300,
  )

  trace(c, 1, 'image_and_file_projections', {
    access,
    accessMissIsUndefined: accessMiss === undefined,
    textOnly: textOnlyImageText(imgRef),
    reqHandleNoAccess: requestImageHandleText(imgRef, { width: 320, height: 240 }),
    reqHandleWithAccess: requestImageHandleText(imgRef, { width: 320, height: 240 }, access),
    offloadedNoAccess: offloadedImageText(imgRef),
    offloadedWithAccess: offloadedImageText(imgRef, access),
    fileHandleNoPath: fileHandleText(fileRef, undefined),
    fileHandleWithPath: fileHandleText(fileRef, '/ro/notes.txt'),
    hasImage: [contentHasImage(imgMsg.content), contentHasImage(plainMsg.content)],
    hasFile: [contentHasFile(fileMsg.content), contentHasFile(plainMsg.content)],
    projFilesIdentityKept: projFiles[0] === plainMsg && projFilesNone[0] === plainMsg,
    projFilesHasId: Object.hasOwn(projFiles[1]!, 'id'),
    projOffIdentityKept: projOff[0] === plainMsg,
    projOffText: projOff[1]!.content[1],
    projTextIdentityKept: projText[0] === plainMsg,
    projTextBlock0: projText[1]!.content[0],
    offloadCount,
    offloadUnbounded,
  })

  const tA: ToolSchema = { name: 'A', description: 'a', inputSchema: { type: 'object' } }
  const tB: ToolSchema = { name: 'B', description: 'b', inputSchema: { type: 'object' }, deferLoading: true }
  const d1 = {
    id: MessageId('d-1'),
    role: 'developer' as const,
    source: { kind: 'user' as const },
    content: [{ type: 'tool-addition' as const, toolName: 'B' }],
  }
  const d2 = {
    id: MessageId('d-2'),
    role: 'developer' as const,
    source: { kind: 'user' as const },
    content: [{ type: 'tool-removal' as const, toolName: 'A' }],
  }
  const hist = {
    tools: [tA],
    updates: [
      { messageId: MessageId('d-1'), additions: [tB] },
      { messageId: MessageId('d-2'), additions: [] },
    ],
  }
  const pUndef = projectToolUpdates([plainMsg, d1, d2], [tA, tB], undefined, hist)
  const pAddOnly = projectToolUpdates([plainMsg, d1, d2], [tA, tB], 'addition-only', hist)
  const pInHist = projectToolUpdates([plainMsg, d1, d2], [tA, tB], 'in-history', hist)
  const pNoHist = projectToolUpdates([plainMsg, d1], [tA], 'in-history', undefined)

  trace(c, 2, 'project_tool_updates', {
    undefMsgLen: pUndef.messages.length,
    undefHasDefer: (pUndef.tools ?? []).some(t => t.deferLoading === true),
    addOnlyMsgLen: pAddOnly.messages.length,
    addOnlyToolNames: (pAddOnly.tools ?? []).map(t => t.name),
    inHistMsgLen: pInHist.messages.length,
    inHistD1Len: pInHist.messages[1]?.content.length ?? 0,
    inHistD2Len: pInHist.messages[2]?.content.length ?? 0,
    inHistDeferB: pInHist.tools?.find(t => t.name === 'B')?.deferLoading === true,
    noHistMsgLen: pNoHist.messages.length,
  })
  casePass(c)
}

function case3(): void {
  const c = 'case_3_v03_block_assembler_replay_and_interruption'
  const a = new BlockAssembler()
  a.push({ type: 'block-start', index: 0, blockType: 'text' })
  a.push({ type: 'block-start', index: 0, blockType: 'reasoning' }) // duplicate ignored
  a.push({ type: 'text-delta', index: 0, text: 'Hel' })
  a.push({ type: 'text-delta', index: 0, text: 'lo' })
  a.push({ type: 'block-end', index: 0, block: { type: 'text', text: 'Hello' } })
  a.push({ type: 'block-end', index: 0, block: { type: 'text', text: 'IGNORED' } }) // first close wins
  a.push({ type: 'text-delta', index: 0, text: ' straggler' }) // ignored after close
  a.push({ type: 'tool-call-delta', index: 1, id: ToolCallId(''), argumentsDelta: '{"x":1}' } as StreamChunk)
  a.push({ type: 'usage', usage: { inputTokens: 10, outputTokens: 20 } })
  a.push({ type: 'finish', reason: { kind: 'stop' } })

  const openOnly = new BlockAssembler()
  openOnly.push({ type: 'tool-call-delta', index: 2, argumentsDelta: '{}' } as StreamChunk)

  const defaultFin = new BlockAssembler().finish
  const badChunkErr = errMsg(() => new BlockAssembler().push({ type: 'bogus' } as never))

  trace(c, 1, 'block_assembler_lifecycle', {
    blocks: a.blocks(),
    usage: a.usage,
    finish: a.finish,
    openToolBlocks: openOnly.blocks(),
    defaultFinish: defaultFin,
    badChunkThrew: badChunkErr.length > 0,
  })

  const mt = new BlockAssembler()
  mt.push({ type: 'block-end', index: 0, block: { type: 'text', text: 'keep' } })
  mt.push({ type: 'block-end', index: 1, block: { type: 'tool-call', id: ToolCallId('c1'), name: 'fn', arguments: '{}' } })
  mt.push({ type: 'finish', reason: { kind: 'max-tokens' }, replayState: { response: { id: 'r1' }, blocks: [{ b: 0 }, { b: 1 }] } })

  const mis = new BlockAssembler()
  mis.push({ type: 'block-end', index: 0, block: { type: 'text', text: 'only' } })
  mis.push({ type: 'finish', reason: { kind: 'stop' }, replayState: { response: { id: 'r2' }, blocks: [{ b: 0 }, { b: 1 }] } })

  const intr = new BlockAssembler()
  intr.push({ type: 'text-delta', index: 0, text: 'partial' })
  intr.push({ type: 'reasoning-delta', index: 1, text: '   ' })
  intr.push({ type: 'reasoning-delta', index: 2, text: 'think' })
  intr.push({ type: 'block-end', index: 3, block: { type: 'tool-call', id: ToolCallId('c2'), name: 'fn', arguments: '{}' } })
  intr.push({ type: 'block-start', index: 4, blockType: 'unknown-kind' })

  trace(c, 2, 'replay_and_interrupted_blocks', {
    mtBlocks: mt.blocks(),
    mtReplay: mt.replayState,
    misReplayIsUndefined: mis.replayState === undefined,
    interruptedBlocks: intr.interruptedBlocks(),
  })
  casePass(c)
}

function case4(): void {
  const c = 'case_4_v04_assistant_stream_compaction_validation_and_readers'
  const acc = new AssistantStreamAccumulator()
  acc.push({ time: 100, chunk: { type: 'block-start', index: 0, blockType: 'text' } })
  acc.push({ time: 101, chunk: { type: 'text-delta', index: 0, text: 'Hi' } })
  acc.push({ time: 105, chunk: { type: 'text-delta', index: 0, text: '!' } })
  const snap1 = acc.snapshot()
  acc.push({ time: 110, chunk: { type: 'reasoning-delta', index: 1, text: 'r' } })
  acc.push({ time: 112, chunk: { type: 'tool-call-delta', index: 2, id: ToolCallId('tc'), name: 'go', argumentsDelta: '{' } })
  acc.push({ time: 115, chunk: { type: 'tool-call-delta', index: 2, id: ToolCallId('tc'), name: 'go', argumentsDelta: '}' } })
  acc.push({ time: 116, chunk: { type: 'tool-call-delta', index: 2, id: ToolCallId('tc'), name: '', argumentsDelta: '{}' } })
  acc.push({ time: 120, chunk: { type: 'usage', usage: { inputTokens: 3, outputTokens: 4 } } })
  acc.push({ time: 121, chunk: { type: 'finish', reason: { kind: 'stop' } } })
  const snap2 = acc.snapshot()
  const expanded = expandAssistantStream(snap2)

  const badRecords: unknown[] = [
    null,
    [],
    { type: 'future' },
    { type: 'text-chunks', time0: 1, index: 0, dt: [], texts: [] },
    { type: 'reasoning-chunks', time0: 1, index: 0, dt: [], texts: [1] },
    { type: 'text-chunks', time0: 0.5, index: 0, dt: [], texts: ['a'] },
    { type: 'text-chunks', time0: 1, index: -0, dt: [], texts: ['a'] },
    { type: 'text-chunks', time0: 1, index: -1, dt: [], texts: ['a'] },
    { type: 'text-chunks', time0: 1, index: 0, dt: [0.5], texts: ['a', 'b'] },
    { type: 'text-chunks', time0: 1, index: 0, dt: [1], texts: ['a'] },
    { type: 'text-chunks', time0: Number.MAX_SAFE_INTEGER, index: 0, dt: [1], texts: ['a', 'b'] },
    { type: 'tool-call-chunks', time0: 1, index: 0, id: '', dt: [], args: ['a'] },
    { type: 'tool-call-chunks', time0: 1, index: 0, id: 'id', name: '', dt: [], args: ['a'] },
    { type: 'tool-call-chunks', time0: 1, index: 0, id: 'id', dt: [], args: [] },
    { type: 'tool-call-chunks', time0: 1, index: 0, id: 'id', dt: [], args: [1] },
    { type: 'chunk', time: 0.5, chunk: { type: 'finish', reason: { kind: 'stop' } } },
    { type: 'chunk', time: 1, chunk: null },
    { type: 'chunk', time: 1, chunk: [] },
    { type: 'chunk', time: 1, chunk: { type: 'future', bad: undefined } },
    { type: 'text-chunks', time0: 1, index: 0, dt: [], texts: ['a'], extra: true },
    { type: 'chunk', time: 1, chunk: { type: 'finish', reason: { kind: 'stop' } }, extra: true },
  ]
  const allBadRejected = badRecords.every(rec => errMsg(() => expandAssistantStream([rec] as never)).length > 0)

  trace(c, 1, 'compaction_and_validation', {
    snap1Len: snap1.length,
    snap2Len: snap2.length,
    expandedLen: expanded.length,
    expanded,
    badCount: badRecords.length,
    allBadRejected,
  })

  let fragReads = 0
  const counted = new Proxy(['', '   ', 'hit', 'never'], {
    get(target, prop, receiver): unknown {
      if (typeof prop === 'string' && /^\d+$/.test(prop)) fragReads += 1
      return Reflect.get(target, prop, receiver)
    },
  })
  const run: AssistantStreamRun = { type: 'text-chunks', time0: 10, index: 0, dt: [1, 2, 3], texts: counted }
  const firstVis = runFirstVisibleTime(run)
  const visReads = fragReads
  fragReads = 0
  const firstTok = runFirstTokenTime(run)
  const tokReads = fragReads

  const unreachable = new Proxy({}, { get() { throw new Error('unreachable') } }) as AssistantStreamRecord
  const shortStream: AssistantStreamRecord[] = [
    { type: 'text-chunks', time0: 50, index: 0, dt: [], texts: ['yo'] },
    unreachable,
  ]
  const sTok = assistantStreamFirstTokenTime(shortStream)
  const sVis = assistantStreamHasVisibleContent(shortStream)
  const sTxt = assistantStreamHasVisibleText(shortStream)

  const compactAsm = assembleAssistantStream(snap2)
  const expAsm = new BlockAssembler()
  for (const item of expanded) expAsm.push(item.chunk)

  trace(c, 2, 'readers_and_early_exit', {
    flags: [
      isTokenDelta({ type: 'text-delta', index: 0, text: '' }),
      isTokenDelta({ type: 'tool-call-delta', index: 0, id: ToolCallId('c'), name: 'n', argumentsDelta: '' }),
      isVisibleChunk({ type: 'reasoning-delta', index: 0, text: '  ' }),
      isVisibleChunk({ type: 'reasoning-delta', index: 0, text: 'x' }),
      chunkHasVisibleText({ type: 'reasoning-delta', index: 0, text: 'x' }),
      chunkHasVisibleText({ type: 'text-delta', index: 0, text: 'x' }),
    ],
    firstVis,
    visReads,
    firstTok,
    tokReads,
    sTok,
    sVis,
    sTxt,
    lastFinish: lastAssistantStreamChunk(snap2, 'finish'),
    usageCount: assistantStreamChunks(snap2, 'usage').length,
    joinedText: joinAssistantStreamText(snap2),
    compactBlocksEqual: JSON.stringify(compactAsm.blocks()) === JSON.stringify(expAsm.blocks()),
  })
  casePass(c)
}

case1()
case2()
case3()
case4()
rawStdoutLog('ALL_SPEC_PASS|4')
