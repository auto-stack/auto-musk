import { AttachmentId } from './rc/packages/attachment/attachment/src/index.ts'
import { ToolCallId } from './rc/packages/llm/llm/src/index.ts'
import { resolveAdapterOptions } from './rc/packages/llm/llm-deepseek/src/config.ts'
import {
  MESSAGES_FILES_BETA,
  MESSAGES_TOOL_CHANGES_BETA,
  messagesApiRoot,
} from './rc/packages/llm/llm-deepseek/src/messages-api.ts'
import { readReplay, replayState } from './rc/packages/llm/llm-deepseek/src/replay.ts'
import { prepareRequestExtensions } from './rc/packages/llm/llm-deepseek/src/request-extensions.ts'
import { serialize } from './rc/packages/llm/llm-deepseek/src/serialize.ts'
import { parseSse } from './rc/packages/llm/llm-deepseek/src/sse.ts'
import { translate } from './rc/packages/llm/llm-deepseek/src/translate.ts'
import { providerError, providerErrorDetail } from './rc/packages/llm/llm-deepseek/src/transport.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function case1(): Promise<void> {
  const id = 'case_1_v01_transport_and_messages_api'
  emit(id, 1, 'messages_api_root_and_betas', {
    files_beta: MESSAGES_FILES_BETA,
    tool_beta: MESSAGES_TOOL_CHANGES_BETA,
    r_base: messagesApiRoot('https://api.deepseek.com/anthropic'),
    r_slash: messagesApiRoot('https://api.deepseek.com/anthropic/'),
    r_v1: messagesApiRoot('https://gw.example/v1'),
    r_v1_slash: messagesApiRoot('https://gw.example/v1/'),
    r_v2: messagesApiRoot('https://gw.example/custom/v2'),
  })

  const e401 = providerError({ error: { message: 'bad token' } }, 401)
  const e402 = providerError({ error: { message: 'billing' } }, 402)
  const hdrs = new Headers({ 'retry-after': '2.5', 'x-request-id': 'req-123' })
  const e429 = providerError({ error: { message: 'slow down' } }, 429, hdrs)
  const eCtx = providerError({ error: { code: 'context_length_exceeded', message: 'too long' } }, 400)
  const e400 = providerError({ error: { message: 'bad req' } }, 400)
  const eOver = providerError({ error: { type: 'overloaded_error', message: 'busy' } }, undefined)
  const e418 = providerError({ error: { message: 'teapot' } }, 418)

  emit(id, 2, 'provider_error_classification', {
    detail: providerErrorDetail({ error: { code: 'c1', type: 't1', message: 'm1' } }),
    c_401: e401.code,
    c_402: e402.code,
    c_429: e429.code,
    d_429: e429.failure.providerRetryAfterMs,
    id_429: e429.failure.requestId,
    c_ctx: eCtx.code,
    c_400: e400.code,
    c_over: eOver.code,
    c_418: e418.code,
    s_418: e418.failure.status,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_replay_and_extensions'
  const env = replayState('deepseek-flash', [
    { type: 'reasoning', signature: 'sig-1' },
    { type: 'text' },
  ])
  const msg = {
    role: 'assistant' as const,
    source: { kind: 'model' as const, model: 'deepseek-flash', replayState: env },
    content: [
      { type: 'reasoning' as const, text: 'think' },
      { type: 'text' as const, text: 'hi' },
    ],
  }
  const own = readReplay(msg as never, 'deepseek-flash')
  const cross = readReplay(msg as never, 'deepseek-v4-pro')
  const reasons: string[] = []
  const badCnt = {
    ...msg,
    source: { kind: 'model' as const, model: 'deepseek-flash', replayState: replayState('deepseek-flash', [{ type: 'text' }]) },
  }
  readReplay(badCnt as never, 'deepseek-flash', r => reasons.push(r))
  const badSig = {
    ...msg,
    source: {
      kind: 'model' as const,
      model: 'deepseek-flash',
      replayState: replayState('deepseek-flash', [{ type: 'reasoning' }, { type: 'text', signature: 'bad' }]),
    },
  }
  readReplay(badSig as never, 'deepseek-flash', r => reasons.push(r))

  emit(id, 1, 'replay_validation', {
    own_len: own?.length,
    own_sig: own?.[0]?.signature,
    cross_undef: cross === undefined,
    degrade_reasons: reasons,
  })

  const unacc: string[] = []
  const okExt = await prepareRequestExtensions(
    { model: 'deepseek-flash' },
    { purpose: 'chat' } as never,
    async () => ({
      fields: { extra: 42 },
      accept: async () => { throw new Error('acc-boom') },
    }),
    () => {},
    err => unacc.push((err as Error).message),
  )
  await okExt.accept()

  let colCode = ''
  try {
    await prepareRequestExtensions(
      { model: 'deepseek-flash' },
      { purpose: 'chat' } as never,
      async () => ({ fields: { model: 'override' }, accept: async () => {} }),
      () => {},
      () => {},
    )
  } catch (err) {
    colCode = (err as { code?: string }).code ?? ''
  }

  let prepCode = ''
  try {
    await prepareRequestExtensions(
      { model: 'deepseek-flash' },
      { purpose: 'chat' } as never,
      async () => { throw new Error('prep-boom') },
      () => {},
      () => {},
    )
  } catch (err) {
    prepCode = (err as { code?: string }).code ?? ''
  }

  emit(id, 2, 'request_extensions', {
    payload: okExt.payload,
    unacc,
    col_code: colCode,
    prep_code: prepCode,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_serialize_turns_and_validation'
  const conn = resolveAdapterOptions({})
  const history = [
    { role: 'system', content: [{ type: 'text', text: 'base-sys' }] },
    { role: 'user', content: [{ type: 'text', text: 'hello' }] },
    { role: 'developer', content: [{ type: 'tool-addition', toolName: 'search' }, { type: 'tool-removal', toolName: 'old' }] },
    {
      role: 'assistant',
      source: {
        kind: 'model',
        model: 'deepseek-flash',
        replayState: replayState('deepseek-flash', [{ type: 'reasoning', signature: 's9' }, { type: 'text' }, { type: 'tool-call' }]),
      },
      content: [
        { type: 'reasoning', text: 'plan' },
        { type: 'text', text: '' },
        { type: 'tool-call', id: ToolCallId('c1'), name: 'search', arguments: '{bad' },
      ],
    },
    { role: 'tool', toolCallId: ToolCallId('c1'), isError: true, content: [{ type: 'text', text: 'fail' }] },
    { role: 'user', content: [{ type: 'text', text: 'next' }] },
  ]
  const wire = serialize(
    {
      model: 'deepseek-flash',
      system: 'top-sys',
      temperature: 0.5,
      stop: ['END'],
      tools: [{ name: 'search', description: 's', parameters: { type: 'object' }, deferLoading: true }],
    } as never,
    conn,
    history as never,
    new Map(),
    () => undefined,
  )

  emit(id, 1, 'serialize_full_conversation', {
    system: wire.system,
    roles: wire.messages.map(m => m.role),
    msg1_types: wire.messages[1]!.content.map(b => b.type),
    msg2_types: wire.messages[2]!.content.map(b => b.type),
    msg2_sig: (wire.messages[2]!.content[0] as { signature?: string }).signature,
    msg2_input: (wire.messages[2]!.content[1] as { input?: unknown }).input,
    msg3_types: wire.messages[3]!.content.map(b => b.type),
    defer: wire.tools?.[0]?.defer_loading,
    effort: wire.output_config?.effort,
    stop: wire.stop_sequences,
  })

  const imgRef = {
    attachmentId: AttachmentId('sha256:img00001'),
    mediaType: 'image/png' as const,
    bytes: 4,
    width: 1,
    height: 1,
  }
  const reqImg = {
    variantId: 'sha256:v1',
    attachment: imgRef,
    data: Uint8Array.of(1, 2, 3, 255),
    mediaType: 'image/png' as const,
    bytes: 4,
    width: 1,
    height: 1,
    depth: 'uchar' as const,
    space: 'srgb' as const,
    hasAlpha: false,
  }
  const imgMap = new Map([[imgRef.attachmentId, reqImg]])
  const wInline = serialize(
    { model: 'deepseek-flash' } as never,
    conn,
    [{ role: 'user', content: [{ type: 'image', attachment: imgRef }] }] as never,
    imgMap as never,
    () => undefined,
  )
  const wFile = serialize(
    { model: 'deepseek-flash' } as never,
    conn,
    [{ role: 'user', content: [{ type: 'image', attachment: imgRef }] }] as never,
    imgMap as never,
    () => undefined,
    undefined,
    new Map([[imgRef.attachmentId, 'file-abc']]) as never,
  )
  const disConn = resolveAdapterOptions({ thinking: 'disabled', reasoningEffort: 'off' })
  let effErr = ''
  try {
    serialize({ model: 'deepseek-flash', reasoningEffort: 'high' } as never, disConn, [], new Map(), () => undefined)
  } catch (err) {
    effErr = (err as { code?: string }).code ?? ''
  }
  let dupErr = ''
  try {
    serialize(
      { model: 'deepseek-flash' } as never,
      conn,
      [{
        role: 'assistant',
        source: { kind: 'model', model: 'deepseek-flash' },
        content: [
          { type: 'tool-call', id: ToolCallId('d'), name: 'a', arguments: '{}' },
          { type: 'tool-call', id: ToolCallId('d'), name: 'b', arguments: '{}' },
        ],
      }] as never,
      new Map(),
      () => undefined,
    )
  } catch (err) {
    dupErr = (err as { code?: string }).code ?? ''
  }
  let unresErr = ''
  try {
    serialize(
      { model: 'deepseek-flash' } as never,
      conn,
      [{
        role: 'assistant',
        source: { kind: 'model', model: 'deepseek-flash' },
        content: [{ type: 'tool-call', id: ToolCallId('u'), name: 'a', arguments: '{}' }],
      }] as never,
      new Map(),
      () => undefined,
    )
  } catch (err) {
    unresErr = (err as { code?: string }).code ?? ''
  }

  emit(id, 2, 'serialize_images_and_errors', {
    inline_type: (wInline.messages[0]!.content[1] as { source: { type: string } }).source.type,
    inline_data: (wInline.messages[0]!.content[1] as { source: { data: string } }).source.data,
    file_type: (wFile.messages[0]!.content[1] as { source: { type: string } }).source.type,
    file_id: (wFile.messages[0]!.content[1] as { source: { file_id: string } }).source.file_id,
    eff_err: effErr,
    dup_err: dupErr,
    unres_err: unresErr,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_sse_and_translate_stream'
  const rawBytes = Buffer.from(': ping\n\ndata: {"type":"message_start","text":"你好"}\n\ndata: {"type":"trailing', 'utf8')
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const b of rawBytes) controller.enqueue(Uint8Array.of(b))
      controller.close()
    },
  })
  let pulses = 0
  const events: Record<string, unknown>[] = []
  for await (const ev of parseSse(stream, () => { pulses += 1 })) events.push(ev)

  let badJsonCode = ''
  try {
    const s = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(Buffer.from('data: not-json\n\n')); c.close() } })
    for await (const _e of parseSse(s, () => {})) void _e
  } catch (err) {
    badJsonCode = (err as { code?: string }).code ?? ''
  }
  let mismatchCode = ''
  try {
    const s = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(Buffer.from('event: ping\ndata: {"type":"other"}\n\n')); c.close() } })
    for await (const _e of parseSse(s, () => {})) void _e
  } catch (err) {
    mismatchCode = (err as { code?: string }).code ?? ''
  }
  let inBandCode = ''
  try {
    const s = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(Buffer.from('data: {"type":"error","error":{"type":"overloaded_error","message":"busy"}}\n\n')); c.close() } })
    for await (const _e of parseSse(s, () => {})) void _e
  } catch (err) {
    inBandCode = (err as { code?: string }).code ?? ''
  }

  emit(id, 1, 'parse_sse_framing', {
    pulses,
    ev_count: events.length,
    ev_text: events[0]?.text,
    bad_json_code: badJsonCode,
    mismatch_code: mismatchCode,
    in_band_code: inBandCode,
  })

  async function* genOk() {
    yield { type: 'message_start', message: { usage: { input_tokens: 10, output_tokens: 0, cache_read_input_tokens: 2 } } }
    yield { type: 'ping' }
    yield { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: 'hmm' } }
    yield { type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'sigA' } }
    yield { type: 'content_block_stop', index: 0 }
    yield { type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 'tc1', name: 'fn', input: {} } }
    yield { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '{"a":1}' } }
    yield { type: 'content_block_stop', index: 1 }
    yield { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 5 } }
    yield { type: 'message_stop' }
  }
  const chunks: Array<Record<string, unknown>> = []
  for await (const ch of translate(genOk(), 'deepseek-flash')) chunks.push(ch as unknown as Record<string, unknown>)

  async function* genRefusal() {
    yield { type: 'message_start', message: { usage: { input_tokens: 3, output_tokens: 1 } } }
    yield { type: 'message_delta', delta: { stop_reason: 'refusal', stop_details: { explanation: 'blocked' } } }
    yield { type: 'message_stop' }
  }
  let refSawUsage = false
  let refCode = ''
  try {
    for await (const ch of translate(genRefusal(), 'deepseek-flash')) {
      if (ch.type === 'usage') refSawUsage = true
    }
  } catch (err) {
    refCode = (err as { code?: string }).code ?? ''
  }

  async function* genEmpty() {
    yield { type: 'message_start', message: { usage: { input_tokens: 1, output_tokens: 0 } } }
    yield { type: 'message_delta', delta: { stop_reason: 'end_turn' } }
    yield { type: 'message_stop' }
  }
  let emptyCode = ''
  try {
    for await (const _ch of translate(genEmpty(), 'deepseek-flash')) void _ch
  } catch (err) {
    emptyCode = (err as { code?: string }).code ?? ''
  }

  async function* genEof() {
    yield { type: 'message_start', message: { usage: { input_tokens: 1, output_tokens: 0 } } }
  }
  let eofCode = ''
  try {
    for await (const _ch of translate(genEof(), 'deepseek-flash')) void _ch
  } catch (err) {
    eofCode = (err as { code?: string }).code ?? ''
  }

  const lastUsage = chunks.find(c => c.type === 'usage')?.usage as { totalTokens?: number }
  const finish = chunks.find(c => c.type === 'finish') as { reason: { kind: string }; replayState: { blocks: Array<{ signature?: string }> } }
  emit(id, 2, 'translate_stream_events', {
    chunk_types: chunks.map(c => c.type),
    total_tokens: lastUsage?.totalTokens,
    finish_reason: finish.reason.kind,
    replay_sig: finish.replayState.blocks[0]?.signature,
    ref_saw_usage: refSawUsage,
    ref_code: refCode,
    empty_code: emptyCode,
    eof_code: eofCode,
  })
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
