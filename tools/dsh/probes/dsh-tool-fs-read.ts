// Behavioral trace probe for PLAN-192 (`@deepseek-ai/dsh-tool-fs` Slice 2/4: 10/21 files).
import { AttachmentError } from '@deepseek-ai/dsh-attachment'
import {
  READ_MAX_BYTES,
  READ_MAX_LINE_LENGTH,
  buildWindow,
  formatReadOutput,
  langFromPath,
  readMetaFromMeta,
} from './rc/packages/fs/tool-fs/src/read-render.ts'
import {
  applyReadImageTool,
  assertImageCapableRoute,
  formatImageReadOutput,
  imageMediaTypeForPath,
  imageRefFromValue,
  sniffImageMediaType,
} from './rc/packages/fs/tool-fs/src/read-image.ts'
import { READ_LIMIT, STREAM_MIN_SIZE, applyReadTool, parseReadArgs } from './rc/packages/fs/tool-fs/src/read.ts'

function emit(caseId: string, step: number, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, op: caseId, step, ...fields })}`)
}

async function captureAsyncErr(fn: () => Promise<unknown>): Promise<{ name: string; code: string; message: string }> {
  try {
    await fn()
    return { name: 'NONE', code: 'NONE', message: 'NO_ERROR' }
  } catch (err) {
    const e = err as { name?: string; code?: string; message?: string }
    return { name: String(e?.name ?? 'Error'), code: String(e?.code ?? ''), message: String(e?.message ?? err) }
  }
}

function captureErr(fn: () => unknown): { name: string; code: string; message: string } {
  try {
    fn()
    return { name: 'NONE', code: 'NONE', message: 'NO_ERROR' }
  } catch (err) {
    const e = err as { name?: string; code?: string; message?: string }
    return { name: String(e?.name ?? 'Error'), code: String(e?.code ?? ''), message: String(e?.message ?? err) }
  }
}

async function case1ReadRender(): Promise<void> {
  const cid = 'case_1_read_render'
  const w1 = await buildWindow(['one\r\ntwo\nthree\nfour'], { offset: 2, limit: 2, maxLineLength: 20, maxBytes: 500 }, 'demo.ts')
  const wTrunc = await buildWindow(['abcdef\n'], { offset: 1, limit: 10, maxLineLength: 4, maxBytes: 500 }, 'long.txt')
  const wByte = await buildWindow(['aaaa\nbbbb\ncccc\n'], { offset: 1, limit: 10, maxLineLength: 20, maxBytes: 9 }, 'cap.txt')
  const wEmpty = await buildWindow([''], { offset: 1, limit: 10, maxLineLength: 20, maxBytes: 500 }, 'empty.txt')
  const wErr = await captureAsyncErr(() => buildWindow(['a\nb'], { offset: 5, limit: 1, maxLineLength: 20, maxBytes: 500 }, 'short.txt'))
  emit(cid, 1, {
    maxLineLen: READ_MAX_LINE_LENGTH,
    maxBytes: READ_MAX_BYTES,
    w1,
    wTrunc,
    wByte,
    wEmpty,
    wErrCode: wErr.code,
    wErrMsg: wErr.message,
  })

  const fmtCont = formatReadOutput('a.ts', { offset: 2, lines: w1.lines, totalLines: w1.totalLines })
  const fmtCap = formatReadOutput('cap.txt', { offset: 1, lines: wByte.lines, totalLines: wByte.totalLines, truncatedByBytes: true })
  const fmtEof = formatReadOutput('empty.txt', { offset: 1, lines: [], totalLines: 0 })
  const goodMeta = { path: 'a.ts', offset: 2, lines: [{ number: 2, text: 'two' }], totalLines: 3, lang: 'ts' }
  const badMeta = readMetaFromMeta({ path: 'a.ts', offset: 2, lines: [{ number: 1, text: 'one' }], totalLines: 3 })
  const nullLangMeta = readMetaFromMeta({ path: 'a.ts', offset: 1, lines: [], totalLines: 0, lang: null })
  emit(cid, 2, {
    fmtCont,
    fmtCap,
    fmtEof,
    langTs: langFromPath('src/a.TSX') ?? null,
    langBad: langFromPath('foo.constructor') ?? null,
    metaOk: readMetaFromMeta(goodMeta) ?? null,
    metaBad: badMeta ?? null,
    metaNullLang: nullLangMeta ?? null,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2ReadImageHelpers(): Promise<void> {
  const cid = 'case_2_read_image_helpers'
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1])
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0])
  const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])
  const txt = new Uint8Array([0x68, 0x65, 0x6c, 0x6c, 0x6f])
  emit(cid, 1, {
    sniffPng: sniffImageMediaType(png) ?? null,
    sniffJpg: sniffImageMediaType(jpg) ?? null,
    sniffGif: sniffImageMediaType(gif) ?? null,
    sniffWebp: sniffImageMediaType(webp) ?? null,
    sniffTxt: sniffImageMediaType(txt) ?? null,
    extPng: imageMediaTypeForPath('a/b.PNG') ?? null,
    extJpg: imageMediaTypeForPath('a/b.jpg') ?? null,
    extNone: imageMediaTypeForPath('README.md') ?? null,
  })

  const ref = imageRefFromValue({
    attachmentId: 'att-1',
    mediaType: 'image/png',
    bytes: 42,
    width: 100,
    height: 200,
    name: 'pic.png',
    originalDimensions: { width: 200, height: 400 },
  })
  const outSame = formatImageReadOutput('/abs/pic.png', ref)
  const outDiff = formatImageReadOutput('/abs/rect.png', {
    attachmentId: 'att-2',
    mediaType: 'image/jpeg',
    bytes: 99,
    width: 100,
    height: 100,
    originalDimensions: { width: 200, height: 300 },
  })
  const noRouteErr = await captureAsyncErr(() => assertImageCapableRoute({ get: () => undefined } as never, { signal: new AbortController().signal } as never, 'x.png'))
  emit(cid, 2, {
    ref,
    outSame,
    outDiff,
    noRouteName: noRouteErr.name,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3ReadAndImageTools(): Promise<void> {
  const cid = 'case_3_read_and_image_tools'
  const parsed = parseReadArgs({ file_path: 'a.txt' }, READ_LIMIT)
  const badLimit = captureErr(() => parseReadArgs({ file_path: 'a.txt', limit: 3000 }, 2000))
  const badOff = captureErr(() => parseReadArgs({ file_path: 'a.txt', offset: 0 }, 2000))
  const nullOff = captureErr(() => parseReadArgs({ file_path: 'a.txt', offset: null as never }, 2000))
  const nullLim = captureErr(() => parseReadArgs({ file_path: 'a.txt', limit: null as never }, 2000))

  const tools = new Map<string, Record<string, (...args: unknown[]) => unknown>>()
  const sections: Array<{ name: string; text: string }> = []
  const emitted: Array<{ ev: string; kind: string }> = []
  const ctx = {
    systemPrompt: {
      getSectionOrder: () => 50,
      section: (s: { name: string; text: (a: { scope: unknown }) => string }) => {
        sections.push({ name: s.name, text: s.text({ scope: 's1' }) })
      },
    },
    tools: {
      register: (def: Record<string, (...args: unknown[]) => unknown> & { name: string }) => {
        tools.set(def.name, def)
      },
      get: (n: string) => tools.get(n),
    },
    fs: {
      resolve: async (req: string) => ({ displayPath: req }),
      stat: async () => ({ type: 'file', size: 12, version: 'v1' }),
      readText: async () => 'hello\nworld\n',
      streamText: async () => ['streamed\n'],
      readBytes: async () => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      processPath: (t: { displayPath: string }) => `/root/${t.displayPath}`,
    },
    workingDirectory: { ensure: async () => '/wd' },
    emit: (ev: string, _t: unknown, obs: { kind: string }) => { emitted.push({ ev, kind: obs.kind }) },
    get: (name: string) => {
      if (name === 'llm') {
        return { resolveModelInfo: async () => ({ inputModalities: ['text', 'image'] }) }
      }
      if (name === 'attachments') {
        return {
          imageLimits: { mediaTypes: ['image/png'], maxImageBytes: 1000, maxMessageImageBytes: 1000, maxImageDimension: 2048, maxImagePixels: 4096 },
          saveImage: (req: { name: string }) => {
            if (req.name === 'corrupt.png') {
              return Promise.reject(new AttachmentError('bad bytes', 'INVALID_IMAGE'))
            }
            if (req.name === 'sync_throw.png') {
              throw new AttachmentError('sync bad', 'INVALID_IMAGE')
            }
            return Promise.resolve({ attachmentId: 'aid-9', mediaType: 'image/png', bytes: 8, width: 1, height: 1, name: req.name })
          },
        }
      }
      return undefined
    },
  }
  applyReadTool(ctx as never, { limit: 2000, maxLineLength: 2000, maxBytes: 51200, streamMinSize: STREAM_MIN_SIZE })
  applyReadImageTool(ctx as never)
  const readTool = tools.get('read')!
  const imgTool = tools.get('read_image')!
  const execCtx = { agent: { id: 'a1', options: { provider: 'p', model: 'm' }, session: { requestHeader: () => undefined } }, signal: new AbortController().signal }
  const readOut = await readTool.execute({ file_path: 'note.ts', offset: 1, limit: 2 }, execCtx) as Record<string, unknown>
  const presCall = readTool.presentCall({ file_path: 'note.ts', offset: 5, limit: 4 })
  const rendered = (readTool.output as unknown as { render: (a: unknown, v: unknown) => Array<{ type: string; text: string }> }).render({ file_path: 'note.ts', offset: 1, limit: 2 }, readOut)
  const meta = (readTool.output as unknown as { presentationMeta: (a: unknown, v: unknown) => unknown }).presentationMeta({ file_path: 'note.ts' }, readOut)
  const presRes = readTool.presentResult({ file_path: 'note.ts' }, { isError: false, content: rendered, meta })
  emit(cid, 1, {
    readLimit: READ_LIMIT,
    streamMin: STREAM_MIN_SIZE,
    parsed,
    badLimitName: badLimit.name,
    badOffName: badOff.name,
    nullOffName: nullOff.name,
    nullLimName: nullLim.name,
    readOut,
    presCall,
    presRes,
    emittedCount: emitted.length,
  })

  const imgOut = await imgTool.execute({ file_path: 'icon.png' }, execCtx)
  const badExtErr = await captureAsyncErr(() => imgTool.execute({ file_path: 'doc.bmp' }, execCtx) as Promise<unknown>)
  const corruptErr = await captureAsyncErr(() => imgTool.execute({ file_path: 'corrupt.png' }, execCtx) as Promise<unknown>)
  const syncThrowErr = await captureAsyncErr(() => imgTool.execute({ file_path: 'sync_throw.png' }, execCtx) as Promise<unknown>)
  emit(cid, 2, {
    imgOut,
    imgCall: imgTool.presentCall({ file_path: 'icon.png' }),
    badExtCode: badExtErr.code,
    corruptCode: corruptErr.code,
    corruptHasFile: corruptErr.message.includes('corrupt.png'),
    syncThrowCode: syncThrowErr.code,
    syncThrowHasFile: syncThrowErr.message.includes('sync_throw.png'),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1ReadRender()
  await case2ReadImageHelpers()
  await case3ReadAndImageTools()
  console.log('ALL_SPEC_PASS|3')
}

void main()
