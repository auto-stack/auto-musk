import type { Context } from '@deepseek-ai/cordis'
import type {
  FileAttachmentRef,
  ImageAttachmentRef,
  ImageRequestTarget,
  RequestImageAttachment,
  SaveFileAttachment,
  SaveFileStreamAttachment,
  SaveImageAttachment,
  StoredImageAttachment,
} from './rc/packages/attachment/attachment/src/index.ts'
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
  prepareImageFile,
  readImageFile,
  readRequestImageFile,
  requestImageVariantId,
  saveImageFile,
  validateImageFile,
} from './rc/packages/attachment/attachment-local/src/index.ts'
import type { Config, PreparedImageFile } from './rc/packages/attachment/attachment-local/src/index.ts'
import {
  fileLeafName,
  readFileStreamVerbatim,
  saveFileStreamVerbatim,
  saveFileVerbatim,
  storedFilePath,
} from './rc/packages/attachment/attachment-local/src/file-store.ts'
import { REQUEST_IMAGE_TRANSFORM_VERSION } from './rc/packages/attachment/attachment-local/src/request-image.ts'
import { normalizedImagePath } from './rc/packages/attachment/attachment-local/src/store.ts'

export function checkSignatures(
  ctx: Context,
  cfg: Config,
  root: string,
  imgRef: ImageAttachmentRef,
  fileRef: FileAttachmentRef,
  saveImg: SaveImageAttachment,
  saveFile: SaveFileAttachment,
  saveStream: SaveFileStreamAttachment,
  stored: StoredImageAttachment,
  target: ImageRequestTarget,
  prepared: PreparedImageFile,
): void {
  const store = new LocalAttachmentStore(ctx, cfg)
  const nums: number[] = [
    DEFAULT_MAX_IMAGE_BYTES,
    DEFAULT_MAX_IMAGES_PER_MESSAGE,
    DEFAULT_MAX_MESSAGE_IMAGE_BYTES,
    DEFAULT_MAX_IMAGE_PIXELS,
    DEFAULT_MAX_IMAGE_DIMENSION,
    DEFAULT_NORMALIZED_IMAGE_MAX_PIXELS,
    DEFAULT_NORMALIZED_IMAGE_MAX_DIMENSION,
    DEFAULT_NORMALIZED_IMAGE_MAX_BYTES,
    DEFAULT_IMAGE_COMPRESSION_CONCURRENCY,
    MAX_IMAGE_COMPRESSION_CONCURRENCY,
  ]
  const ver: string = REQUEST_IMAGE_TRANSFORM_VERSION
  const leaf: string = fileLeafName('a/b.txt')
  const ip: string = normalizedImagePath(root, imgRef)
  const fp: string = storedFilePath(root, fileRef)
  const vid = requestImageVariantId(imgRef, target)
  const p1: Promise<PreparedImageFile> = prepareImageFile(saveImg, store.imageLimits, store.normalizationPolicy)
  const p2: Promise<void> = validateImageFile(saveImg, store.imageLimits, store.normalizationPolicy)
  const p3: Promise<ImageAttachmentRef> = commitPreparedImageFile(root, prepared)
  const p4: Promise<ImageAttachmentRef> = saveImageFile(root, saveImg, store.imageLimits, store.normalizationPolicy)
  const p5: Promise<StoredImageAttachment> = readImageFile(root, imgRef)
  const p6: Promise<FileAttachmentRef> = saveFileVerbatim(root, saveFile)
  const p7: Promise<FileAttachmentRef> = saveFileStreamVerbatim(root, saveStream)
  const p8: AsyncIterable<Uint8Array> = readFileStreamVerbatim(root, fileRef)
  const p9: Promise<RequestImageAttachment> = readRequestImageFile(root, stored, target)
  void [nums, ver, leaf, ip, fp, vid, p1, p2, p3, p4, p5, p6, p7, p8, p9]
}
