import {
  CompressionLimiter,
  compressionFailure,
} from './rc/packages/attachment/attachment-local/src/compression-limiter.ts'
import {
  IMAGE_ENCODING_QUALITIES,
  WEBP_ENCODING_EFFORT,
  encodeFirstWithinLimit,
  isExhaustedEncoding,
} from './rc/packages/attachment/attachment-local/src/encoding.ts'
import {
  detectImage,
  encodedAlphaIsCompatible,
  probeImage,
} from './rc/packages/attachment/attachment-local/src/image.ts'
import {
  canPassThroughNormalization,
  normalizeImage,
} from './rc/packages/attachment/attachment-local/src/normalization.ts'
import { requireSharp } from './rc/packages/attachment/attachment-local/src/sharp.ts'
import { AttachmentError } from './rc/packages/attachment/attachment/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function case1(): Promise<void> {
  const id = 'case_1_v01_limiter_and_encoding_ladder'
  const origErr = new Error('boom')
  const normNonErr = compressionFailure('raw-str')
  const limiter = new CompressionLimiter(1)
  let active = 0
  let maxActive = 0
  const order: string[] = []

  const p1 = limiter.run(async () => {
    active += 1
    if (active > maxActive) maxActive = active
    order.push('t1')
    active -= 1
    return 'a'
  })
  const p2 = limiter.run(() => {
    active += 1
    if (active > maxActive) maxActive = active
    order.push('t2')
    active -= 1
    throw new Error('sync-boom')
  })
  const p3 = limiter.run(async () => {
    active += 1
    if (active > maxActive) maxActive = active
    order.push('t3')
    active -= 1
    throw 'raw-str'
  })

  const r1 = await p1
  let r2Msg = ''
  try {
    await p2
  } catch (err) {
    r2Msg = (err as Error).message
  }
  let r3Msg = ''
  try {
    await p3
  } catch (err) {
    r3Msg = (err as Error).message
  }

  emit(id, 1, 'compression_limiter', {
    same_err_ref: compressionFailure(origErr) === origErr,
    non_err_msg: normNonErr.message,
    non_err_has_cause: Object.prototype.hasOwnProperty.call(normNonErr, 'cause'),
    non_err_cause: (normNonErr as Error & { cause?: unknown }).cause,
    max_active: maxActive,
    order,
    r1,
    r2_msg: r2Msg,
    r3_msg: r3Msg,
  })

  let firstCalls = 0
  const firstRes = await encodeFirstWithinLimit([
    async () => { firstCalls += 1; return { data: new Uint8Array(50) } },
    async () => { firstCalls += 1; return { data: new Uint8Array(40) } },
    async () => { firstCalls += 1; return { data: new Uint8Array(30) } },
  ], 100)
  const firstExh = isExhaustedEncoding(firstRes)

  let exhCalls = 0
  const exhRes = await encodeFirstWithinLimit([
    async () => { exhCalls += 1; return { data: new Uint8Array(120) } },
    async () => { exhCalls += 1; return { data: new Uint8Array(90) } },
    async () => { exhCalls += 1; return { data: new Uint8Array(110) } },
  ], 50)
  const exhFlag = isExhaustedEncoding(exhRes)

  let emptyMsg = ''
  try {
    await encodeFirstWithinLimit([], 100)
  } catch (err) {
    emptyMsg = (err as Error).message
  }

  emit(id, 2, 'encoding_ladder_and_limit', {
    qualities: [...IMAGE_ENCODING_QUALITIES],
    effort: WEBP_ENCODING_EFFORT,
    first_calls: firstCalls,
    first_len: firstExh ? firstRes.smallest.data.byteLength : firstRes.data.byteLength,
    first_exhausted: firstExh,
    exh_calls: exhCalls,
    exh_exhausted: exhFlag,
    exh_smallest_len: exhFlag ? exhRes.smallest.data.byteLength : exhRes.data.byteLength,
    empty_msg: emptyMsg,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_image_probe_detect_and_alpha'
  const sharp = requireSharp()
  const png8x6 = new Uint8Array(await sharp({
    create: { width: 8, height: 6, channels: 3, background: { r: 10, g: 20, b: 30 } },
  }).png().toBuffer())
  const png10x10 = new Uint8Array(await sharp({
    create: { width: 10, height: 10, channels: 3, background: { r: 10, g: 20, b: 30 } },
  }).png().toBuffer())
  const png10x6 = new Uint8Array(await sharp({
    create: { width: 10, height: 6, channels: 3, background: { r: 10, g: 20, b: 30 } },
  }).png().toBuffer())

  const probed = await probeImage(png8x6)
  let invalidCode = ''
  try {
    await probeImage(Uint8Array.of(1, 2, 3))
  } catch (err) {
    invalidCode = (err as AttachmentError).code
  }

  emit(id, 1, 'alpha_compat_and_probe', {
    a_undef: encodedAlphaIsCompatible(undefined, { mediaType: 'image/jpeg', hasAlpha: false }),
    a_webp_drop: encodedAlphaIsCompatible(true, { mediaType: 'image/webp', hasAlpha: false }),
    a_jpeg_drop: encodedAlphaIsCompatible(true, { mediaType: 'image/jpeg', hasAlpha: false }),
    a_webp_add: encodedAlphaIsCompatible(false, { mediaType: 'image/webp', hasAlpha: true }),
    a_webp_keep: encodedAlphaIsCompatible(true, { mediaType: 'image/webp', hasAlpha: true }),
    valid_media: probed.mediaType,
    valid_w: probed.width,
    valid_h: probed.height,
    valid_anim: probed.animated,
    valid_meta: probed.carriesMetadata,
    invalid_code: invalidCode,
  })

  let pixelsCode = ''
  try {
    await detectImage(png10x10, { maxPixels: 50 })
  } catch (err) {
    pixelsCode = (err as AttachmentError).code
  }
  let dimCode = ''
  try {
    await detectImage(png10x6, { maxDimension: 8 })
  } catch (err) {
    dimCode = (err as AttachmentError).code
  }
  const exact = await detectImage(png10x6, { maxDimension: 10 })
  let badCode = ''
  try {
    await detectImage(Uint8Array.of(1, 2, 3))
  } catch (err) {
    badCode = (err as AttachmentError).code
  }

  emit(id, 2, 'detect_limits', {
    pixels_code: pixelsCode,
    dim_code: dimCode,
    exact_w: exact.width,
    exact_h: exact.height,
    bad_code: badCode,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_normalization_passthrough_and_resize'
  const base = {
    mediaType: 'image/png' as const,
    width: 8,
    height: 6,
    animated: false,
    carriesMetadata: false,
    depth: 'uchar',
    space: 'srgb',
    hasAlpha: false,
  }
  const policy = { maxPixels: 1000, maxDimension: 20, maxBytes: 1000 }
  emit(id, 1, 'passthrough_matrix', {
    clean: canPassThroughNormalization(base, 500, policy),
    gif: canPassThroughNormalization({ ...base, mediaType: 'image/gif' }, 500, policy),
    animated: canPassThroughNormalization({ ...base, animated: true }, 500, policy),
    metadata: canPassThroughNormalization({ ...base, carriesMetadata: true }, 500, policy),
    ushort: canPassThroughNormalization({ ...base, depth: 'ushort' }, 500, policy),
    over_bytes: canPassThroughNormalization(base, 1001, policy),
    over_pixels: canPassThroughNormalization({ ...base, width: 40, height: 30 }, 500, policy),
    over_dim: canPassThroughNormalization({ ...base, width: 21, height: 1 }, 500, policy),
  })

  const sharp = requireSharp()
  const png8x6 = new Uint8Array(await sharp({
    create: { width: 8, height: 6, channels: 3, background: { r: 10, g: 20, b: 30 } },
  }).png().toBuffer())
  const det8 = await detectImage(png8x6)
  const ptRes = await normalizeImage(png8x6, det8, { maxPixels: 10000, maxDimension: 100, maxBytes: 100000 })

  const png40x20 = new Uint8Array(await sharp({
    create: { width: 40, height: 20, channels: 3, background: { r: 80, g: 120, b: 160 } },
  }).png().toBuffer())
  const det40 = await detectImage(png40x20)
  const rzRes = await normalizeImage(png40x20, det40, { maxPixels: 10000, maxDimension: 20, maxBytes: 100000 })

  emit(id, 2, 'normalize_passthrough_and_resize', {
    same_ref: ptRes.data === png8x6,
    pt_media: ptRes.mediaType,
    pt_w: ptRes.width,
    pt_h: ptRes.height,
    rz_media: rzRes.mediaType,
    rz_w: rzRes.width,
    rz_h: rzRes.height,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_normalization_errors_and_lazy_sharp'
  const policy = { maxPixels: 1000, maxDimension: 20, maxBytes: 1000 }
  const runBad = async (mediaType: 'image/png' | 'image/jpeg', depth: string): Promise<{ code: string; msg: string }> => {
    try {
      await normalizeImage(Uint8Array.of(1, 2, 3), {
        mediaType,
        width: 5000,
        height: 5000,
        animated: false,
        carriesMetadata: false,
        depth,
        space: 'srgb',
        hasAlpha: false,
      }, policy)
      return { code: '', msg: '' }
    } catch (err) {
      const ae = err as AttachmentError
      return { code: ae.code, msg: ae.message }
    }
  }
  const e1 = await runBad('image/png', 'float')
  const e2 = await runBad('image/png', 'ushort')
  const e3 = await runBad('image/jpeg', 'uchar')

  emit(id, 1, 'normalize_error_labels', {
    err1_code: e1.code,
    err1_msg: e1.msg,
    err2_code: e2.code,
    err2_msg: e2.msg,
    err3_code: e3.code,
    err3_msg: e3.msg,
  })

  const s1 = requireSharp()
  const s2 = requireSharp()
  const ae = new AttachmentError('bad', 'INVALID_IMAGE')
  emit(id, 2, 'verify_mismatch_and_lazy_sharp', {
    sharp_same_ref: s1 === s2,
    att_same_ref: compressionFailure(ae) === ae,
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
