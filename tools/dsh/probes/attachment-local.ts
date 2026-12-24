import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { AttachmentError, AttachmentId } from './rc/packages/attachment/attachment/src/index.ts'
import LocalAttachmentStore, {
  DEFAULT_IMAGE_COMPRESSION_CONCURRENCY,
  DEFAULT_MAX_IMAGES_PER_MESSAGE,
  DEFAULT_MAX_IMAGE_BYTES,
  DEFAULT_MAX_IMAGE_DIMENSION,
  DEFAULT_MAX_IMAGE_PIXELS,
  DEFAULT_MAX_MESSAGE_IMAGE_BYTES,
  DEFAULT_NORMALIZED_IMAGE_MAX_BYTES,
  DEFAULT_NORMALIZED_IMAGE_MAX_DIMENSION,
  DEFAULT_NORMALIZED_IMAGE_MAX_PIXELS,
  MAX_IMAGE_COMPRESSION_CONCURRENCY,
  commitPreparedImageFile,
  readImageFile,
  readRequestImageFile,
  requestImageVariantId,
} from './rc/packages/attachment/attachment-local/src/index.ts'
import {
  fileLeafName,
  readFileStreamVerbatim,
  saveFileStreamVerbatim,
  saveFileVerbatim,
  storedFilePath,
} from './rc/packages/attachment/attachment-local/src/file-store.ts'
import { REQUEST_IMAGE_TRANSFORM_VERSION } from './rc/packages/attachment/attachment-local/src/request-image.ts'
import { normalizedImagePath } from './rc/packages/attachment/attachment-local/src/store.ts'
import { requireSharp } from './rc/packages/attachment/attachment-local/src/sharp.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

const PNG_1X1 = Uint8Array.from(Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWNgZGIGAAAOAAeCcsnOAAAAAElFTkSuQmCC',
  'base64',
))

async function case1(): Promise<void> {
  const id = 'case_1_v01_file_leaf_name_and_paths'
  const longMulti = 'é'.repeat(150)
  const sanitizedLong = fileLeafName(longMulti)
  emit(id, 1, 'file_leaf_name_rules', {
    undef: fileLeafName(undefined),
    plain: fileLeafName('report.pdf'),
    win_path: fileLeafName('C:\\Users\\a\\secret\\doc.txt'),
    posix_path: fileLeafName('/tmp/x/pic.png'),
    ctl_and_bad: fileLeafName('bad\u0000name<>:"|?*.txt'),
    con_txt: fileLeafName('con.txt'),
    nul_upper: fileLeafName('NUL'),
    com1_log: fileLeafName('com1.log'),
    trailing_dots: fileLeafName('  trailing..  '),
    dot: fileLeafName('.'),
    dotdot: fileLeafName('..'),
    empty: fileLeafName(''),
    long_utf8_bytes: Buffer.byteLength(sanitizedLong, 'utf8'),
    long_utf8_le_255: Buffer.byteLength(sanitizedLong, 'utf8') <= 255,
  })

  const service = new LocalAttachmentStore(new Context(), { dshHome: 'C:\\dsh-home-test' })
  const hexA = 'a'.repeat(64)
  const refOk = {
    attachmentId: AttachmentId(`sha256:${hexA}`),
    mediaType: 'image/png' as const,
    bytes: 1,
    width: 1,
    height: 1,
  }
  const frefOk = {
    attachmentId: AttachmentId(`sha256:${hexA}`),
    name: 'notes.bin',
    bytes: 4,
  }
  let badImgPathCode = ''
  try {
    normalizedImagePath(service.root, { ...refOk, attachmentId: AttachmentId('invalid') })
  } catch (err) {
    badImgPathCode = (err as AttachmentError).code
  }
  let badFileDigestCode = ''
  try {
    storedFilePath(service.root, { ...frefOk, attachmentId: AttachmentId('sha256:short') })
  } catch (err) {
    badFileDigestCode = (err as AttachmentError).code
  }
  let badFileNameCode = ''
  try {
    storedFilePath(service.root, { ...frefOk, name: '../escape.txt' })
  } catch (err) {
    badFileNameCode = (err as AttachmentError).code
  }
  let conc0Err = false
  try {
    new LocalAttachmentStore(new Context(), { imageCompressionConcurrency: 0 })
  } catch {
    conc0Err = true
  }
  let conc9Err = false
  try {
    new LocalAttachmentStore(new Context(), { imageCompressionConcurrency: 9 })
  } catch {
    conc9Err = true
  }

  emit(id, 2, 'host_paths_and_invalid_refs', {
    def_max_img_bytes: DEFAULT_MAX_IMAGE_BYTES,
    def_max_imgs_msg: DEFAULT_MAX_IMAGES_PER_MESSAGE,
    def_max_msg_bytes: DEFAULT_MAX_MESSAGE_IMAGE_BYTES,
    def_max_pixels: DEFAULT_MAX_IMAGE_PIXELS,
    def_max_dim: DEFAULT_MAX_IMAGE_DIMENSION,
    def_norm_pixels: DEFAULT_NORMALIZED_IMAGE_MAX_PIXELS,
    def_norm_dim: DEFAULT_NORMALIZED_IMAGE_MAX_DIMENSION,
    def_norm_bytes: DEFAULT_NORMALIZED_IMAGE_MAX_BYTES,
    def_conc: DEFAULT_IMAGE_COMPRESSION_CONCURRENCY,
    max_conc: MAX_IMAGE_COMPRESSION_CONCURRENCY,
    svc_conc: service.imageCompressionConcurrency,
    img_path_suffix: service.imageHostPath(refOk).replace(/\\/g, '/').endsWith(`/attachments/v1/objects/aa/${hexA}`),
    file_path_suffix: service.fileHostPath(frefOk).replace(/\\/g, '/').endsWith(`/attachments/v1/files/aa/${hexA}/notes.bin`),
    bad_img_path_code: badImgPathCode,
    bad_file_digest_code: badFileDigestCode,
    bad_file_name_code: badFileNameCode,
    conc_0_err: conc0Err,
    conc_9_err: conc9Err,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_variant_id_and_verbatim_files'
  const hexA = 'a'.repeat(64)
  const refA = {
    attachmentId: AttachmentId(`sha256:${hexA}`),
    mediaType: 'image/png' as const,
    bytes: 100,
    width: 200,
    height: 100,
  }
  const v1 = requestImageVariantId(refA, { width: 1024, height: 1024, maxBytes: 1048576 })
  const v2 = requestImageVariantId(refA, { width: 1280, height: 720, maxBytes: 1048576 })
  const v3 = requestImageVariantId(refA, { width: 1024, height: 1024, maxBytes: 524288 })
  emit(id, 1, 'request_image_variant_id_parity', {
    version: REQUEST_IMAGE_TRANSFORM_VERSION,
    v1,
    v2,
    v3,
    v1_ne_v2: v1 !== v2,
    v1_ne_v3: v1 !== v3,
  })

  const dshHome = await mkdtemp(join(tmpdir(), 'dsh114-files-'))
  try {
    const root = join(dshHome, 'attachments', 'v1')
    const data = Uint8Array.of(0, 1, 2, 255)
    const fref = await saveFileVerbatim(root, { data, name: 'notes.bin' })
    const aliasRef = await saveFileVerbatim(root, { data, name: 'alias.bin' })
    const emptyRef = await saveFileVerbatim(root, { data: new Uint8Array(0), name: 'empty.bin' })
    const streamRef = await saveFileStreamVerbatim(root, {
      data: (async function* (): AsyncIterable<Uint8Array> {
        yield Uint8Array.of(0, 1)
        yield Uint8Array.of(2, 255)
      })(),
      name: 'stream.bin',
    })
    const readBack: number[] = []
    for await (const chunk of readFileStreamVerbatim(root, streamRef)) {
      for (const b of chunk) readBack.push(b)
    }
    const diskBytes = Array.from(await readFile(storedFilePath(root, fref)))
    let badStreamCode = ''
    try {
      for await (const _c of readFileStreamVerbatim(root, {
        attachmentId: AttachmentId('invalid'),
        name: 'bad.bin',
        bytes: 0,
      })) {
        void _c
      }
    } catch (err) {
      badStreamCode = (err as AttachmentError).code
    }
    emit(id, 2, 'save_and_read_verbatim_file', {
      f_id: fref.attachmentId,
      f_name: fref.name,
      f_bytes: fref.bytes,
      dedup_same_id: aliasRef.attachmentId === fref.attachmentId,
      empty_id: emptyRef.attachmentId,
      empty_bytes: emptyRef.bytes,
      stream_same_id: streamRef.attachmentId === fref.attachmentId,
      read_back: readBack,
      disk_match: JSON.stringify(diskBytes) === JSON.stringify([0, 1, 2, 255]),
      bad_stream_code: badStreamCode,
    })
  } finally {
    await rm(dshHome, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_image_store_and_batch_validation'
  const dshHome = await mkdtemp(join(tmpdir(), 'dsh114-img-'))
  try {
    const service = new LocalAttachmentStore(new Context(), { dshHome })
    const ref = await service.saveImage({ data: PNG_1X1, mediaType: 'image/png', name: 'C:\\tmp\\dir\\photo.png' })
    const stored = await service.readImage(ref)

    let badValidateCode = ''
    try {
      await service.validateImage({ data: Uint8Array.of(1, 2, 3), mediaType: 'image/png' })
    } catch (err) {
      badValidateCode = (err as AttachmentError).code
    }
    const limited = new LocalAttachmentStore(new Context(), { dshHome, maxImageBytes: 1 })
    let tooLargeCode = ''
    try {
      await limited.validateImage({ data: PNG_1X1, mediaType: 'image/png' })
    } catch (err) {
      tooLargeCode = (err as AttachmentError).code
    }
    emit(id, 1, 'save_read_and_dedup_image', {
      name: ref.name,
      media_type: ref.mediaType,
      w: ref.width,
      h: ref.height,
      bytes: ref.bytes,
      read_same_id: stored.ref.attachmentId === ref.attachmentId,
      read_same_len: stored.data.byteLength === ref.bytes,
      bad_validate_code: badValidateCode,
      too_large_code: tooLargeCode,
    })

    const dshHome2 = await mkdtemp(join(tmpdir(), 'dsh114-batch-'))
    try {
      const svc2 = new LocalAttachmentStore(new Context(), { dshHome: dshHome2 })
      let batchErrCode = ''
      try {
        await svc2.saveImages([
          { data: PNG_1X1, mediaType: 'image/png' },
          { data: Uint8Array.of(1, 2, 3), mediaType: 'image/png' },
        ])
      } catch (err) {
        batchErrCode = (err as AttachmentError).code
      }
      let missingCode = ''
      try {
        await readImageFile(svc2.root, {
          attachmentId: AttachmentId(`sha256:${'f'.repeat(64)}`),
          mediaType: 'image/png',
          width: 1,
          height: 1,
          bytes: 1,
        })
      } catch (err) {
        missingCode = (err as AttachmentError).code
      }
      let mismatchCode = ''
      try {
        await commitPreparedImageFile(svc2.root, {
          data: PNG_1X1,
          ref: {
            attachmentId: AttachmentId(`sha256:${'0'.repeat(64)}`),
            mediaType: 'image/png',
            width: 1,
            height: 1,
            bytes: PNG_1X1.byteLength,
          },
        })
      } catch (err) {
        mismatchCode = (err as AttachmentError).code
      }
      emit(id, 2, 'batch_prepare_before_write_and_errors', {
        batch_err_code: batchErrCode,
        missing_code: missingCode,
        mismatch_code: mismatchCode,
      })
    } finally {
      await rm(dshHome2, { recursive: true, force: true })
    }
  } finally {
    await rm(dshHome, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_request_image_and_shared_dedup'
  const dshHome = await mkdtemp(join(tmpdir(), 'dsh114-req-'))
  try {
    const cacheRoot = join(dshHome, 'cache', 'attachments')
    const service = new LocalAttachmentStore(new Context(), { dshHome })
    const ref1 = await service.saveImage({ data: PNG_1X1, mediaType: 'image/png' })
    const stored1 = await service.readImage(ref1)

    let badWCode = ''
    try {
      await readRequestImageFile(cacheRoot, stored1, { width: 0, height: 10, maxBytes: 1000 })
    } catch (err) {
      badWCode = (err as AttachmentError).code
    }
    let badHCode = ''
    try {
      await readRequestImageFile(cacheRoot, stored1, { width: 10, height: -1, maxBytes: 1000 })
    } catch (err) {
      badHCode = (err as AttachmentError).code
    }
    let badBCode = ''
    try {
      await readRequestImageFile(cacheRoot, stored1, { width: 10, height: 10, maxBytes: 0 })
    } catch (err) {
      badBCode = (err as AttachmentError).code
    }
    const req1 = await service.readImageRequest(ref1, { width: 10, height: 10, maxBytes: 1024 })
    emit(id, 1, 'request_image_targets_and_passthrough', {
      bad_w_code: badWCode,
      bad_h_code: badHCode,
      bad_b_code: badBCode,
      pass_variant_match: req1.variantId === requestImageVariantId(ref1, { width: 10, height: 10, maxBytes: 1024 }),
      pass_w: req1.width,
      pass_h: req1.height,
      pass_depth: req1.depth,
      pass_space: req1.space,
      pass_alpha: req1.hasAlpha,
      pass_bytes: req1.bytes,
    })

    const sharp = requireSharp()
    const landBuf = new Uint8Array(await sharp({
      create: { width: 200, height: 100, channels: 3, background: { r: 20, g: 40, b: 60 } },
    }).png().toBuffer())
    const portBuf = new Uint8Array(await sharp({
      create: { width: 100, height: 200, channels: 3, background: { r: 60, g: 40, b: 20 } },
    }).png().toBuffer())
    const landRef = await service.saveImage({ data: landBuf, mediaType: 'image/png' })
    const portRef = await service.saveImage({ data: portBuf, mediaType: 'image/png' })
    const landReq = await service.readImageRequest(landRef, { width: 100, height: 100, maxBytes: 100000 })
    const portReq = await service.readImageRequest(portRef, { width: 100, height: 100, maxBytes: 100000 })

    const ctrl = new AbortController()
    ctrl.abort('custom-cancel')
    let abortReasonVal: unknown = undefined
    try {
      await service.readImageRequest(landRef, { width: 100, height: 100, maxBytes: 100000 }, ctrl.signal)
    } catch (err) {
      abortReasonVal = err
    }

    emit(id, 2, 'request_image_resize_and_abort', {
      land_w: landReq.width,
      land_h: landReq.height,
      land_depth: landReq.depth,
      land_space: landReq.space,
      land_alpha: landReq.hasAlpha,
      port_w: portReq.width,
      port_h: portReq.height,
      port_depth: portReq.depth,
      port_space: portReq.space,
      port_alpha: portReq.hasAlpha,
      abort_reason: abortReasonVal,
    })
  } finally {
    await rm(dshHome, { recursive: true, force: true })
  }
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
