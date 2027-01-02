// Dual-side differential probe for `@deepseek-ai/dsh-client-file-upload` (PLAN-233).
import { Context } from './rc/vendor/cordis/src/index.ts'
import { RemoteError } from './rc/packages/typert/protocol/src/index.ts'
import { FILE_UPLOAD_PATH, FILE_UPLOAD_ROUTE } from './rc/packages/client/file-upload/src/protocol.ts'
import { handleFileUploadHttp } from './rc/packages/client/file-upload/src/http-route.ts'
import { FileUploads } from './rc/packages/client/file-upload/src/index.ts'
import { FileUploadRuntime, fileUploadWorker } from './rc/packages/client/file-upload/src/client/runtime.ts'
import { apply, inject } from './rc/packages/client/file-upload/src/client/index.ts'

function emit(caseId: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...payload })}`)
}

async function flush(n = 8): Promise<void> {
  for (let i = 0; i < n; i++) await Promise.resolve()
}

function makeHostCtx(origin = 'user') {
  const session = { header: { origin } }
  const agent: any = { id: 's1', session }
  const agents = new Map<string, any>([['s1', agent]])
  let cmdResolver: any
  let registeredRoute: any
  const ctx = new Context()
  ctx.provide('agents' as any, { get: (id: string) => agents.get(id) } as any)
  ctx.provide('attachments' as any, {
    imageLimits: { mediaTypes: ['image/png', 'image/jpeg'], maxImageBytes: 5, maxMessageImageBytes: 4 },
    isAttachmentError: (e: any) => e?.__isAtt === true,
    async admitEncodedFile(req: any) { return { attachmentId: 'att-enc', name: req.name ?? 'f.bin', bytes: 3 } },
    async saveFileStream(req: any) {
      let total = 0
      for await (const c of req.data) total += c.byteLength
      if (req.name === 'fail-att') throw Object.assign(new Error('bad att'), { __isAtt: true, code: 'BAD_FILE' })
      if (req.name === 'fail-raw') throw new Error('disk full')
      return { attachmentId: 'att-str', name: req.name ?? 's.bin', bytes: total }
    },
    async saveImages(items: any[]) {
      return items.map((it) => ({
        attachmentId: 'img-1',
        mediaType: it.mediaType,
        bytes: it.data.byteLength,
        width: 10,
        height: 20,
        ...(it.name === undefined ? {} : { name: it.name }),
      }))
    },
  } as any)
  ctx.provide('commands' as any, {
    registerFileReceiptResolver(r: any) { cmdResolver = r; return () => { cmdResolver = undefined } },
  } as any)
  ctx.provide('connection' as any, {
    fetch: {
      register(route: any) { registeredRoute = route; return () => { registeredRoute = undefined } },
    },
  } as any)
  const svc = new FileUploads(ctx)
  return { ctx, agent, session, agents, svc, getCmdResolver: () => cmdResolver, getRoute: () => registeredRoute }
}

function makeStream(chunks: any[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(ctrl) {
      for (const c of chunks) ctrl.enqueue(c)
      ctrl.close()
    },
  })
}

async function case1(): Promise<void> {
  const id = 'case_1_protocol_and_http_route'
  const h = makeHostCtx()
  const r405 = await handleFileUploadHttp(h.svc, new Request(`http://127.0.0.1${FILE_UPLOAD_PATH}`, { method: 'GET' }))
  const r415 = await handleFileUploadHttp(h.svc, new Request(`http://127.0.0.1${FILE_UPLOAD_PATH}`, {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
  }))
  const r400 = await handleFileUploadHttp(h.svc, new Request(`http://127.0.0.1${FILE_UPLOAD_PATH}`, {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream' },
  }))
  const rOk = await handleFileUploadHttp(h.svc, new Request(`http://127.0.0.1${FILE_UPLOAD_PATH}?sessionId=s1&name=a%20b.txt`, {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream' },
    body: makeStream([new Uint8Array([1, 2, 3])]),
    duplex: 'half',
  } as any))
  const jOk: any = await rOk.json()
  const rImg = await handleFileUploadHttp(h.svc, new Request(`http://127.0.0.1${FILE_UPLOAD_PATH}?sessionId=s1&mediaType=image%2Fpng`, {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream' },
    body: makeStream([new Uint8Array([1, 2, 3, 4])]),
    duplex: 'half',
  } as any))
  const jImg: any = await rImg.json()
  const rErr = await handleFileUploadHttp(h.svc, new Request(`http://127.0.0.1${FILE_UPLOAD_PATH}?sessionId=s1&name=fail-att`, {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream' },
    body: makeStream([new Uint8Array([1])]),
    duplex: 'half',
  } as any))
  const jErr: any = await rErr.json()
  const rRaw = await handleFileUploadHttp(h.svc, new Request(`http://127.0.0.1${FILE_UPLOAD_PATH}?sessionId=s1&name=fail-raw`, {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream' },
    body: makeStream([new Uint8Array([1])]),
    duplex: 'half',
  } as any))
  const jRaw: any = await rRaw.json()

  emit(id, 1, 'http_route', {
    path: FILE_UPLOAD_PATH,
    route: FILE_UPLOAD_ROUTE,
    s405: r405.status,
    allow405: r405.headers.get('allow') ?? '',
    s415: r415.status,
    s400: r400.status,
    okStatus: rOk.status,
    okCache: rOk.headers.get('cache-control') ?? '',
    okOk: jOk.ok,
    okFileName: jOk.value.file.name,
    okFileBytes: jOk.value.file.bytes,
    imgOk: jImg.ok,
    imgMt: jImg.value.image.mediaType,
    imgBytes: jImg.value.image.bytes,
    errOk: jErr.ok,
    errCode: jErr.error.code,
    errReason: jErr.error.details.reason,
    rawCode: jRaw.error.code,
    routeRegistered: h.getRoute()?.path === FILE_UPLOAD_PATH,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_file_uploads_service_receipts_and_guards'
  const h = makeHostCtx()
  const unreg = h.svc.registerAgentResolver(async () => { throw new RemoteError('session/not-found', 'missing', { sessionId: 'cold' } as any) })
  let dupResolverErr = false
  try { h.svc.registerAgentResolver(async () => h.agent) } catch { dupResolverErr = true }
  unreg()

  const ac = new AbortController()
  ac.abort(new Error('nope'))
  let abortedErr = false
  try { await h.svc.upload(h.agent, { data: 'AA==' }, ac.signal) } catch { abortedErr = true }

  const f1 = await h.svc.upload(h.agent, { data: 'AQID', name: 'doc.txt' }, new AbortController().signal)
  const img1 = await h.svc.uploadImageStream({
    sessionId: 's1' as any,
    data: makeStream([new Uint8Array([1, 2])]),
    mediaType: 'image/png',
  })
  const cmdFileFound = h.getCmdResolver()(h.agent, f1.receiptId) !== undefined
  const cmdImgHidden = h.getCmdResolver()(h.agent, img1.receiptId) === undefined

  let badImgTypeCode = ''
  try {
    await h.svc.uploadImageStream({ sessionId: 's1' as any, data: makeStream([]), mediaType: 'image/bmp' })
  } catch (e: any) { badImgTypeCode = e?.details?.reason ?? '' }

  let tooLargeCode = ''
  try {
    await h.svc.uploadImageStream({ sessionId: 's1' as any, data: makeStream([new Uint8Array([1, 2, 3, 4, 5])]), mediaType: 'image/png' })
  } catch (e: any) { tooLargeCode = e?.details?.reason ?? '' }

  // Bind rollback vs commit + retire on session/event
  const bRoll = h.svc.bindPrompt(h.agent, [f1.receiptId], 'req-1')
  bRoll[Symbol.dispose]()
  h.svc.retirePrompt(h.agent, 'req-1')
  const keptAfterRollback = h.svc.resolve(h.agent, f1.receiptId) !== undefined

  const bCommit = h.svc.bindPrompt(h.agent, [f1.receiptId], 'req-2')
  bCommit.commit()
  bCommit[Symbol.dispose]()
  h.ctx.emit('session/event' as any, h.session, { type: 'user/message', data: { source: { kind: 'user', rpcId: 'req-2' } } })
  const goneAfterEvent = h.svc.resolve(h.agent, f1.receiptId) === undefined

  let bindMissingCode = ''
  try { h.svc.bindPrompt(h.agent, ['unknown' as any], 'req-x') } catch (e: any) { bindMissingCode = e?.details?.reason ?? '' }

  h.ctx.emit('session/disposed' as any, h.session)
  const goneAfterDispose = h.svc.resolve(h.agent, img1.receiptId) === undefined

  const hSub = makeHostCtx('subagent')
  let subErrCode = ''
  try { await hSub.svc.upload(hSub.agent, { data: 'AA==' }, new AbortController().signal) } catch (e: any) { subErrCode = e?.details?.reason ?? '' }

  emit(id, 1, 'service_guards', {
    dupResolverErr,
    abortedErr,
    cmdFileFound,
    cmdImgHidden,
    badImgTypeCode,
    tooLargeCode,
    keptAfterRollback,
    goneAfterEvent,
    bindMissingCode,
    goneAfterDispose,
    subErrCode,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_file_upload_worker_blob_and_stream'
  const blobMsgs: any[] = []
  const streamMsgs: any[] = []
  const badMsgs: any[] = []
  const origBlob = globalThis.Blob
  const fakeBlob = new Blob([new Uint8Array([1, 2, 3])])
  const xhrScope: any = { onmessage: null, postMessage: (m: any) => blobMsgs.push(m) }
  fileUploadWorker(xhrScope, () => {
    const x: any = {
      upload: { onprogress: null },
      status: 200,
      responseText: 'ok-blob',
      withCredentials: false,
      headers: {} as Record<string, string>,
      open(_m: string, _u: string) {},
      setRequestHeader(k: string, v: string) { x.headers[k] = v },
      send(_b: Blob) {
        x.upload.onprogress({ loaded: 2, lengthComputable: true, total: 3 })
        x.upload.onprogress({ loaded: 3, lengthComputable: false, total: 0 })
        x.onload({})
      },
    }
    return x
  })
  xhrScope.onmessage({ data: { url: 'http://h/u', body: fakeBlob, headers: { 'content-type': 'application/octet-stream' } } })

  const stScope: any = { onmessage: null, postMessage: (m: any) => streamMsgs.push(m) }
  let gotDuplex = ''
  fileUploadWorker(stScope, undefined, async (_u, init) => {
    gotDuplex = init.duplex
    const r = (init.body as ReadableStream<Uint8Array>).getReader()
    while (!(await r.read()).done) { /* drain */ }
    return new Response('ok-stream', { status: 200 })
  })
  stScope.onmessage({ data: { url: 'http://h/u', body: makeStream([new Uint8Array([1, 2]), new Uint8Array([3])]), headers: {} } })
  await flush(20)

  const badScope: any = { onmessage: null, postMessage: (m: any) => badMsgs.push(m) }
  fileUploadWorker(badScope)
  badScope.onmessage({ data: { url: 'http://h/u', body: 'not-a-body', headers: {} } })
  void origBlob

  emit(id, 1, 'worker', {
    blobKinds: blobMsgs.map(m => m.kind),
    blobTotal0: blobMsgs[0]?.total ?? -1,
    blobHasTotal1: Object.prototype.hasOwnProperty.call(blobMsgs[1] ?? {}, 'total'),
    blobStatus: blobMsgs[2]?.status ?? 0,
    blobBody: blobMsgs[2]?.body ?? '',
    streamKinds: streamMsgs.map(m => m.kind),
    streamLoaded: streamMsgs.filter(m => m.kind === 'progress').map(m => m.loaded),
    gotDuplex,
    streamBody: streamMsgs.at(-1)?.body ?? '',
    badMsg: badMsgs[0]?.message ?? '',
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_file_upload_runtime_and_validators'
  const origHook = (globalThis as any).__DSH_FILE_UPLOAD__
  try {
    let lastPath = ''
    let gotB64 = ''
    ;(globalThis as any).__DSH_FILE_UPLOAD__ = {
      async fetch(input: string | URL) {
        lastPath = String(input)
        if (lastPath.includes('name=bad')) {
          return new Response(JSON.stringify({
            ok: true,
            value: { receiptId: 'rf', file: { attachmentId: 'af', name: 'x.txt', bytes: 3 } },
          }), { status: 500 })
        }
        if (lastPath.includes('name=badshape')) return new Response(JSON.stringify({ ok: true, value: { receiptId: 'r' } }), { status: 200 })
        if (lastPath.includes('mediaType=')) {
          return new Response(JSON.stringify({
            ok: true,
            value: { receiptId: 'ri', image: { attachmentId: 'ai', mediaType: 'image/png', bytes: 4, width: 10, height: 10 } },
          }), { status: 200 })
        }
        return new Response(JSON.stringify({
          ok: true,
          value: { receiptId: 'rf', file: { attachmentId: 'af', name: 'x.txt', bytes: 3 } },
        }), { status: 200 })
      },
    }
    const ctx = new Context()
    ctx.provide('remote' as any, {
      fileUploads: {
        async upload(_sid: string, req: any) {
          gotB64 = req.data
          return { ok: true, value: { receiptId: 'rr', file: { attachmentId: 'ar', name: req.name ?? 'b', bytes: 3 } } }
        },
      },
    } as any)
    apply(ctx)
    await flush()
    const rt = ctx.get('fileUpload') as FileUploadRuntime

    const rBytes = await rt.upload('s1' as any, new Uint8Array([1, 2, 3]), 'b.bin')
    const rBlob = await rt.upload('s1' as any, new Blob([new Uint8Array([1, 2, 3])]), 'x.txt')
    const blobPath = lastPath
    const rImg = await rt.uploadImage('s1' as any, new Blob([new Uint8Array([1, 2, 3, 4])]), 'image/png')
    let http500Err = false
    try { await rt.upload('s1' as any, new Blob([]), 'bad') } catch { http500Err = true }
    let badShapeErr = false
    try { await rt.upload('s1' as any, new Blob([]), 'badshape') } catch { badShapeErr = true }

    emit(id, 1, 'runtime', {
      clientInject: inject,
      gotB64,
      bytesReceipt: rBytes.ok ? rBytes.value.receiptId : '',
      blobPath,
      blobReceipt: rBlob.ok ? rBlob.value.receiptId : '',
      imgReceipt: rImg.ok ? rImg.value.receiptId : '',
      imgMt: rImg.ok ? rImg.value.image.mediaType : '',
      http500Err,
      badShapeErr,
    })
    console.log(`CASE_PASS|${id}`)
  } finally {
    if (origHook === undefined) delete (globalThis as any).__DSH_FILE_UPLOAD__
    else (globalThis as any).__DSH_FILE_UPLOAD__ = origHook
  }
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
