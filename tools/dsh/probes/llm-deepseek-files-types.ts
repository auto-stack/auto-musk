import type { AttachmentStore, RequestImageAttachment } from './rc/packages/attachment/attachment/src/index.ts'
import type { ImageAttachmentAccessResolver, RequestMessage } from './rc/packages/llm/llm/src/index.ts'
import type { DeepSeekConnectionOptions } from './rc/packages/llm/llm-deepseek/src/types.ts'
import { DeepSeekFileId, DeepSeekFileScope } from './rc/packages/llm/llm-deepseek/src/file-id.ts'
import { deepSeekFileScope, DeepSeekUploadIndex } from './rc/packages/llm/llm-deepseek/src/upload-index.ts'
import {
  DeepSeekFilesClient,
  DeepSeekFilesError,
  isFilesQuotaError,
  MAX_FILE_UPLOAD_BYTES,
  MAX_FILE_EXPIRY_SECONDS,
  MAX_STORED_FILE_BYTES,
  MAX_STORED_FILE_COUNT,
  MIN_FILE_EXPIRY_SECONDS,
} from './rc/packages/llm/llm-deepseek/src/files-api.ts'
import { DeepSeekFileStore, MAX_IMAGE_BYTES } from './rc/packages/llm/llm-deepseek/src/file-store.ts'
import { imagePricing, inlineImages, prepareFileIds, prepareImages } from './rc/packages/llm/llm-deepseek/src/images.ts'
import { FileResolutionFailure, RequestFiles } from './rc/packages/llm/llm-deepseek/src/request-files.ts'

export function checkSignatures(
  conn: DeepSeekConnectionOptions,
  history: readonly RequestMessage[],
  attachments: AttachmentStore | undefined,
  access: ImageAttachmentAccessResolver,
  signal: AbortSignal,
  ver: RequestImageAttachment,
  versions: ReadonlyMap<RequestImageAttachment['attachment']['attachmentId'], RequestImageAttachment>,
): void {
  const fid = DeepSeekFileId('file-1')
  const scope = DeepSeekFileScope('a'.repeat(64))
  const s2 = deepSeekFileScope('https://api.deepseek.com/anthropic', '[]')
  const idx = new DeepSeekUploadIndex('/tmp/test-files-v3.json')
  const err = new DeepSeekFilesError('boom', 429, 'quota exceeded')
  const q: boolean = isFilesQuotaError(err)
  const client = new DeepSeekFilesClient({ baseURL: 'https://api.deepseek.com/anthropic', headers: {} })
  const store = new DeepSeekFileStore({ index: idx })
  const rf = new RequestFiles(store, { baseURL: 'https://api.deepseek.com/anthropic', headers: {} }, { expiresAfterSeconds: 3600, refreshMarginSeconds: 60, quotaCleanupBatch: 2 }, 1000, signal, () => {})
  const frf = new FileResolutionFailure(err)
  const p1 = prepareImages(history, conn, 'm', attachments, access, signal)
  const p2 = inlineImages(history, versions, conn)
  const p3 = prepareFileIds(history, versions, rf)
  const pr = imagePricing(conn, 'm', access)
  void [
    fid, scope, s2, idx, err, q, client, store, rf, frf, p1, p2, p3, pr,
    MIN_FILE_EXPIRY_SECONDS, MAX_FILE_EXPIRY_SECONDS, MAX_FILE_UPLOAD_BYTES,
    MAX_STORED_FILE_COUNT, MAX_STORED_FILE_BYTES, MAX_IMAGE_BYTES, ver,
  ]
}
