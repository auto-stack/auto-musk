import {
  CompressionLimiter,
  compressionFailure,
} from './rc/packages/attachment/attachment-local/src/compression-limiter.ts'
import {
  IMAGE_ENCODING_QUALITIES,
  WEBP_ENCODING_EFFORT,
  encodeFirstWithinLimit,
  encodingLadder,
  isExhaustedEncoding,
} from './rc/packages/attachment/attachment-local/src/encoding.ts'
import type {
  EncodedCandidate,
  EncodedImage,
  ExhaustedEncoding,
} from './rc/packages/attachment/attachment-local/src/encoding.ts'
import {
  detectImage,
  encodedAlphaIsCompatible,
  probeImage,
} from './rc/packages/attachment/attachment-local/src/image.ts'
import type { DecodedImageLimits, DetectedImage } from './rc/packages/attachment/attachment-local/src/image.ts'
import {
  canPassThroughNormalization,
  normalizeImage,
} from './rc/packages/attachment/attachment-local/src/normalization.ts'
import type { NormalizationPolicy, NormalizedImage } from './rc/packages/attachment/attachment-local/src/normalization.ts'
import { requireSharp } from './rc/packages/attachment/attachment-local/src/sharp.ts'

export function checkSignatures(data: Uint8Array, detected: DetectedImage, policy: NormalizationPolicy): void {
  const lim = new CompressionLimiter(2)
  const err: Error = compressionFailure('x')
  const qs: readonly number[] = IMAGE_ENCODING_QUALITIES
  const eff: number = WEBP_ENCODING_EFFORT
  const okAlpha: boolean = encodedAlphaIsCompatible(true, { mediaType: 'image/webp', hasAlpha: false })
  const limits: DecodedImageLimits = { maxPixels: 100, maxDimension: 20 }
  const pass: boolean = canPassThroughNormalization(detected, 10, policy)
  const p1: Promise<DetectedImage> = probeImage(data)
  const p2: Promise<DetectedImage> = detectImage(data, limits)
  const p3: Promise<NormalizedImage> = normalizeImage(data, detected, policy)
  const p4: Promise<EncodedImage | ExhaustedEncoding<EncodedImage>> = encodeFirstWithinLimit(
    encodingLadder(requireSharp()(data), false),
    1024,
  )
  const cand: EncodedCandidate = { data }
  const exh: boolean = isExhaustedEncoding({ smallest: cand })
  void [lim, err, qs, eff, okAlpha, pass, p1, p2, p3, p4, exh]
}
