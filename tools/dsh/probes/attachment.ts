import { Context } from '@deepseek-ai/cordis'
import {
  AttachmentError,
  AttachmentId,
  AttachmentStore,
  ImageVariantId,
  admitEncodedFile,
  admitEncodedImages,
  isAttachmentError,
  isImageAdmissionError,
  longEdgeDimensions,
  requestImageDimensions,
} from '@deepseek-ai/dsh-attachment'
import type {
  ImageAttachmentLimits,
  ImageAttachmentRef,
  SaveFileAttachment,
  SaveImageAttachment,
  StoredImageAttachment,
} from '@deepseek-ai/dsh-attachment'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

function errCode(err: unknown): string {
  const e = err as { code?: string; name?: string }
  return `${e.name ?? ''}:${e.code ?? ''}`
}

class MemoryAttachmentStore extends AttachmentStore {
  readonly imageLimits: ImageAttachmentLimits
  readonly log: string[] = []
  private nextId = 1

  constructor(ctx: Context, limits: ImageAttachmentLimits) {
    super(ctx)
    this.imageLimits = limits
  }

  async validateImage(input: SaveImageAttachment): Promise<void> {
    this.log.push(`val:${input.mediaType}:${input.data.byteLength}`)
    if (input.name === 'bad.png') {
      throw new AttachmentError('corrupt image', 'INVALID_IMAGE')
    }
  }

  async saveImage(input: SaveImageAttachment): Promise<ImageAttachmentRef> {
    this.log.push(`save:${input.mediaType}:${input.data.byteLength}`)
    const id = AttachmentId(`img-${this.nextId++}`)
    const ref: ImageAttachmentRef = {
      attachmentId: id,
      mediaType: input.mediaType,
      bytes: input.data.byteLength,
      width: 10,
      height: 10,
    }
    if (input.name !== undefined) ref.name = input.name
    return ref
  }

  async readImage(_ref: ImageAttachmentRef): Promise<StoredImageAttachment> {
    throw new AttachmentError('missing', 'ATTACHMENT_NOT_FOUND')
  }
}

class FileCapableStore extends MemoryAttachmentStore {
  savedFiles: Array<{ len: number; hasName: boolean; name: string }> = []

  override async saveFile(input: SaveFileAttachment) {
    this.savedFiles.push({ len: input.data.byteLength, hasName: input.name !== undefined, name: input.name ?? '' })
    return {
      attachmentId: AttachmentId('file-1'),
      name: input.name ?? 'file.bin',
      bytes: input.data.byteLength,
    }
  }
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_brands_and_error_classification'
  const aid = AttachmentId('sha-abc')
  const vid = ImageVariantId('var-1')
  const admErr = new AttachmentError('bad b64', 'INVALID_IMAGE_BASE64')
  const storErr = new AttachmentError('missing', 'ATTACHMENT_NOT_FOUND')
  const plainErr = Object.assign(new Error('foreign'), { code: 'INVALID_IMAGE' })
  const nonErrObj = { code: 'INVALID_IMAGE' }
  const unknownErr = Object.assign(new Error('other'), { code: 'OTHER' })

  trace(c, 1, 'brands_and_error_fields', {
    aid,
    vid,
    admName: admErr.name,
    admCode: admErr.code,
    admIsErr: admErr instanceof Error,
    storCode: storErr.code,
  })
  trace(c, 2, 'classification_matrix', {
    isAttAdm: isAttachmentError(admErr),
    isImgAdm: isImageAdmissionError(admErr),
    isAttStor: isAttachmentError(storErr),
    isImgStor: isImageAdmissionError(storErr),
    isAttPlain: isAttachmentError(plainErr),
    isImgPlain: isImageAdmissionError(plainErr),
    isAttNonErr: isAttachmentError(nonErrObj),
    isAttUnknown: isAttachmentError(unknownErr),
  })
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_request_projection_geometry'
  trace(c, 1, 'request_image_dimensions_matrix', {
    noEnlarge: requestImageDimensions(400, 300, 500000),
    landscape: requestImageDimensions(2000, 1000, 500000),
    portrait: requestImageDimensions(1000, 2000, 500000),
    shrinkEdge: requestImageDimensions(1001, 1000, 250000),
    tinyBudget: requestImageDimensions(1000, 10, 1),
  })
  trace(c, 2, 'long_edge_dimensions_matrix', {
    exactFit: longEdgeDimensions(800, 600, 800),
    largerEdge: longEdgeDimensions(800, 600, 1200),
    landscape: longEdgeDimensions(1600, 900, 800),
    portrait: longEdgeDimensions(900, 1600, 800),
  })
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_base64_admission_and_batch_order'
  const ctx = new Context()
  const limits: ImageAttachmentLimits = {
    maxImageBytes: 100,
    maxImagesPerMessage: 2,
    maxMessageImageBytes: 10,
    maxImagePixels: 10000,
    maxImageDimension: 200,
    mediaTypes: ['image/png', 'image/jpeg'],
  }
  const store = new FileCapableStore(ctx, limits)
  const okRefs = await admitEncodedImages(store, [
    { mediaType: 'image/png', data: 'YWJj', name: 'a.png' },
    { mediaType: 'image/jpeg', data: 'ZA==' },
  ])
  const orderLog = [...store.log]

  const badInputs = ['', 'YWJj ', 'AB==', 'YWJj===']
  const badCodes: string[] = []
  for (const b of badInputs) {
    try {
      await admitEncodedImages(store, [{ mediaType: 'image/png', data: b }])
      badCodes.push('ok')
    } catch (e) {
      badCodes.push(errCode(e))
    }
  }
  const emptyFile = await admitEncodedFile(store, { data: '' })
  const namedFile = await admitEncodedFile(store, { data: 'YWJj', name: 'doc.txt' })
  trace(c, 1, 'canonical_base64_and_order', {
    refIds: okRefs.map(r => r.attachmentId),
    refBytes: okRefs.map(r => r.bytes),
    refHasNames: okRefs.map(r => r.name !== undefined),
    orderLog,
    badCodes,
    emptyFileBytes: emptyFile.bytes,
    namedFileBytes: namedFile.bytes,
    namedFileName: namedFile.name,
  })

  const batchErrs: string[] = []
  const batches: SaveImageAttachment[][] = [
    [
      { mediaType: 'image/png', data: new Uint8Array(1) },
      { mediaType: 'image/png', data: new Uint8Array(1) },
      { mediaType: 'image/png', data: new Uint8Array(1) },
    ],
    [{ mediaType: 'image/png', data: new Uint8Array(11) }],
    [{ mediaType: 'image/gif', data: new Uint8Array(1) }],
  ]
  for (const b of batches) {
    try {
      await store.saveImages(b)
      batchErrs.push('ok')
    } catch (e) {
      batchErrs.push(errCode(e))
    }
  }
  store.log.length = 0
  let failAtSecond = ''
  try {
    await store.saveImages([
      { mediaType: 'image/png', data: new Uint8Array(2), name: 'ok.png' },
      { mediaType: 'image/png', data: new Uint8Array(2), name: 'bad.png' },
    ])
  } catch (e) {
    failAtSecond = errCode(e)
  }
  trace(c, 2, 'batch_limits_and_validate_first', {
    batchErrs,
    failAtSecond,
    logAfterFail: [...store.log],
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_prompt_content_and_default_rejections'
  const ctx = new Context()
  const limits: ImageAttachmentLimits = {
    maxImageBytes: 100,
    maxImagesPerMessage: 2,
    maxMessageImageBytes: 6,
    maxImagePixels: 10000,
    maxImageDimension: 200,
    mediaTypes: ['image/png'],
  }
  const store = new MemoryAttachmentStore(ctx, limits)
  const storedRef: ImageAttachmentRef = {
    attachmentId: AttachmentId('pre-1'),
    mediaType: 'image/png',
    bytes: 3,
    width: 1,
    height: 1,
  }
  const fileRef = { attachmentId: AttachmentId('f-1'), name: 'n.txt', bytes: 2 }

  const admitted = await store.admitPromptContent([
    { type: 'text', text: 'hi' },
    { type: 'file', attachment: fileRef },
    { type: 'image', attachment: storedRef, encodedBytes: 3 },
    { type: 'image', mediaType: 'image/png', data: 'YWJj' },
  ])
  let overErr = ''
  try {
    await store.admitPromptContent([
      { type: 'image', attachment: storedRef, encodedBytes: 4 },
      { type: 'image', mediaType: 'image/png', data: 'YWJj' },
    ])
  } catch (e) {
    overErr = errCode(e)
  }
  trace(c, 1, 'admit_prompt_content', {
    types: admitted.map(p => p.type),
    lastRefBytes: (admitted[3] as { attachment: ImageAttachmentRef }).attachment.bytes,
    overErr,
  })

  const defaultErrs: string[] = []
  try {
    await store.saveFile({ data: new Uint8Array(1) })
  } catch (e) {
    defaultErrs.push(errCode(e))
  }
  try {
    await store.readImageRequest(storedRef, { width: 10, height: 10, maxBytes: 100 })
  } catch (e) {
    defaultErrs.push(errCode(e))
  }
  const ac = new AbortController()
  ac.abort(new Error('stopped'))
  let abortThrown = false
  try {
    await store.readImageRequest(storedRef, { width: 10, height: 10, maxBytes: 100 }, ac.signal)
  } catch (e) {
    abortThrown = (e as Error).message === 'stopped'
  }
  let readFileStreamErr = ''
  const rfsIter = store.readFileStream(fileRef)
  try {
    for await (const _chunk of rfsIter) {
      // unreachable
    }
  } catch (e) {
    readFileStreamErr = errCode(e)
  }
  let readFileStreamAbort = false
  const rfsAbortIter = store.readFileStream(fileRef, ac.signal)
  try {
    for await (const _chunk of rfsAbortIter) {
      // unreachable
    }
  } catch (e) {
    readFileStreamAbort = (e as Error).message === 'stopped'
  }
  trace(c, 2, 'default_unsupported_and_paths', {
    imgHostPathUndef: store.imageHostPath(storedRef) === undefined,
    fileHostPathUndef: store.fileHostPath(fileRef) === undefined,
    defaultErrs,
    abortThrown,
    readFileStreamErr,
    readFileStreamAbort,
    storeIsErr: store.isAttachmentError(new AttachmentError('x', 'ATTACHMENT_CORRUPT')),
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
