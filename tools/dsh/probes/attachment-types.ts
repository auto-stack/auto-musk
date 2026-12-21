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
import type { ImageAttachmentLimits } from '@deepseek-ai/dsh-attachment'

const _id: AttachmentId = AttachmentId('a1')
const _vid: ImageVariantId = ImageVariantId('v1')
const _err: AttachmentError = new AttachmentError('bad', 'INVALID_IMAGE')
const _isA: boolean = isAttachmentError(_err)
const _isAdm: boolean = isImageAdmissionError(_err)
const _dims = requestImageDimensions(1000, 500, 100000)
const _edge = longEdgeDimensions(1000, 500, 400)
const _admi = admitEncodedImages
const _admf = admitEncodedFile
const _store: typeof AttachmentStore = AttachmentStore
const _limits: ImageAttachmentLimits | null = null
void _id
void _vid
void _isA
void _isAdm
void _dims
void _edge
void _admi
void _admf
void _store
void _limits
