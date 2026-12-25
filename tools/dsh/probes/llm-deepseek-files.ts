import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { AttachmentId, ImageVariantId } from './rc/packages/attachment/attachment/src/index.ts'
import type { RequestImageAttachment } from './rc/packages/attachment/attachment/src/index.ts'
import { resolveAdapterOptions } from './rc/packages/llm/llm-deepseek/src/config.ts'
import { DeepSeekFileId } from './rc/packages/llm/llm-deepseek/src/file-id.ts'
import {
  DeepSeekFilesClient,
  DeepSeekFilesError,
  isFilesQuotaError,
  MAX_FILE_EXPIRY_SECONDS,
  MAX_FILE_UPLOAD_BYTES,
  MAX_STORED_FILE_BYTES,
  MAX_STORED_FILE_COUNT,
  MIN_FILE_EXPIRY_SECONDS,
} from './rc/packages/llm/llm-deepseek/src/files-api.ts'
import { DeepSeekFileStore, MAX_IMAGE_BYTES } from './rc/packages/llm/llm-deepseek/src/file-store.ts'
import { inlineImages, prepareFileIds, prepareImages } from './rc/packages/llm/llm-deepseek/src/images.ts'
import { FileResolutionFailure, RequestFiles } from './rc/packages/llm/llm-deepseek/src/request-files.ts'
import { deepSeekFileScope, DeepSeekUploadIndex } from './rc/packages/llm/llm-deepseek/src/upload-index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

const ATT1 = AttachmentId(`sha256:${'1'.repeat(64)}`)
const ATT2 = AttachmentId(`sha256:${'2'.repeat(64)}`)
const VAR1 = ImageVariantId(`sha256:${'a'.repeat(64)}`)
const VAR2 = ImageVariantId(`sha256:${'b'.repeat(64)}`)
const NOW_MS = 1_700_000_000_000

function makeVersion(attId: typeof ATT1, varId: typeof VAR1, bytes: number, name?: string, hasAlpha = false): RequestImageAttachment {
  const data = new Uint8Array(bytes)
  for (let i = 0; i < bytes; i++) data[i] = (i + 1) % 256
  return {
    attachment: { attachmentId: attId, mediaType: 'image/png', width: 10, height: 10, bytes, ...(name ? { name } : {}) },
    variantId: varId,
    mediaType: 'image/png',
    width: 10,
    height: 10,
    bytes,
    hasAlpha,
    data,
  }
}

function fakeResponse(ok: boolean, status: number, body: unknown): Response {
  return {
    ok,
    status,
    json: async () => body,
  } as Response
}

async function case1(): Promise<void> {
  const id = 'case_1_v01_file_id_and_upload_index'
  const s1 = deepSeekFileScope('https://api.deepseek.com/anthropic', '[["x-api-key","k1"]]')
  const s2 = deepSeekFileScope('https://api.deepseek.com/anthropic///', '[["x-api-key","k1"]]')
  const s3 = deepSeekFileScope('https://api.deepseek.com/anthropic', '[["x-api-key","k2"]]')
  emit(id, 1, 'file_scope_hashing', {
    scope_hex: s1,
    slash_same: s1 === s2,
    cred_diff: s1 !== s3,
    fid: DeepSeekFileId('file-xyz'),
  })

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh117-idx-'))
  try {
    const idxPath = path.join(tmpDir, 'files-v3.json')
    const idx = new DeepSeekUploadIndex(idxPath)
    const r1 = {
      scope: s1,
      attachmentId: ATT1,
      variantId: VAR1,
      fileId: DeepSeekFileId('file-1'),
      bytes: 12,
      createdAt: NOW_MS,
      expiresAt: NOW_MS + 600_000,
    }
    const r1Dup = { ...r1, fileId: DeepSeekFileId('file-1-dup') }
    const c1 = await idx.commit(r1, NOW_MS, 60_000)
    const c2 = await idx.commit(r1Dup, NOW_MS, 60_000)
    const hit = await idx.get(s1, VAR1, NOW_MS, 60_000)
    const missExp = await idx.get(s1, VAR1, NOW_MS + 550_000, 60_000)
    await idx.remove(s1, [{ variantId: VAR1, fileId: DeepSeekFileId('file-other') }])
    const stillThere = await idx.get(s1, VAR1, NOW_MS, 60_000)
    await idx.remove(s1, [{ variantId: VAR1, fileId: DeepSeekFileId('file-1') }])
    const afterRm = await idx.get(s1, VAR1, NOW_MS, 60_000)
    await idx.commit(r1, NOW_MS, 60_000)
    await idx.clear(s1)
    const afterClear = await idx.get(s1, VAR1, NOW_MS, 60_000)
    await fs.writeFile(idxPath, '{not json', 'utf8')
    const afterCorrupt = await idx.get(s1, VAR1, NOW_MS, 60_000)
    emit(id, 2, 'upload_index_lifecycle', {
      c1_acc: c1.accepted,
      c2_acc: c2.accepted,
      c2_fid: c2.record.fileId,
      hit_fid: hit?.fileId ?? '',
      miss_exp_undef: missExp === undefined,
      still_there: stillThere !== undefined,
      after_rm_undef: afterRm === undefined,
      after_clear_undef: afterClear === undefined,
      after_corrupt_undef: afterCorrupt === undefined,
    })
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_files_api_client'
  const seen: { url: string; method: string; beta: string | null; ver: string | null; auth: string | null }[] = []
  const client = new DeepSeekFilesClient({
    baseURL: 'https://api.deepseek.com/anthropic/',
    headers: { 'X-Api-Key': 'sk-test' },
    fetch: async (input, init) => {
      const url = String(input)
      const hdrs = new Headers(init?.headers)
      seen.push({
        url,
        method: init?.method ?? 'GET',
        beta: hdrs.get('anthropic-beta'),
        ver: hdrs.get('anthropic-version'),
        auth: hdrs.get('x-api-key'),
      })
      if (init?.method === 'POST') {
        return fakeResponse(true, 200, {
          id: 'file-up-1',
          type: 'file',
          mime_type: 'image/png',
          size_bytes: 4,
          created_at: '2026-01-02T03:04:05Z',
          filename: 'dsh-test.png',
        })
      }
      if (url.includes('/files?')) {
        return fakeResponse(true, 200, {
          data: [{
            id: 'file-up-1',
            type: 'file',
            mime_type: 'image/png',
            size_bytes: 4,
            created_at: '2026-01-02T03:04:05Z',
            filename: 'dsh-test.png',
          }],
          first_id: null,
          last_id: 'file-up-1',
          has_more: false,
        })
      }
      if (init?.method === 'DELETE') {
        return fakeResponse(true, 200, { id: 'file/a b', type: 'file_deleted' })
      }
      return fakeResponse(true, 200, {
        id: 'file/a b',
        type: 'file',
        mime_type: 'image/png',
        size_bytes: 4,
        created_at: '2026-01-02T03:04:05Z',
        filename: 'dsh-test.png',
      })
    },
  })
  const up = await client.upload({
    data: new Uint8Array([1, 2, 3, 4]),
    mediaType: 'image/png',
    filename: 'dsh-test.png',
    expiresAfterSeconds: 3600,
  })
  const page = await client.list({ after: DeepSeekFileId('cur 1'), limit: 5 })
  const ret = await client.retrieve(DeepSeekFileId('file/a b'))
  await client.delete(DeepSeekFileId('file/a b'))
  emit(id, 1, 'files_api_crud', {
    min_exp: MIN_FILE_EXPIRY_SECONDS,
    max_exp: MAX_FILE_EXPIRY_SECONDS,
    max_up: MAX_FILE_UPLOAD_BYTES,
    max_cnt: MAX_STORED_FILE_COUNT,
    max_bytes: MAX_STORED_FILE_BYTES,
    up_id: up.id,
    up_created: up.createdAt,
    up_expires: up.expiresAt,
    list_url: seen[1]!.url,
    first_undef: page.firstId === undefined,
    last_id: page.lastId ?? '',
    ret_url: seen[2]!.url,
    ret_id: ret.id,
    hdr_beta: seen[0]!.beta ?? '',
    hdr_ver: seen[0]!.ver ?? '',
    hdr_auth: seen[0]!.auth ?? '',
  })

  const e401 = new DeepSeekFilesError('no auth', 401, 'unauthorized')
  const e429 = new DeepSeekFilesError('slow', 429, 'rate limit')
  const e503 = new DeepSeekFilesError('down', 503, 'overloaded')
  const e400 = new DeepSeekFilesError('full', 400, 'File count QUOTA exceeded')
  emit(id, 2, 'files_api_errors', {
    c_401: e401.code,
    s_401: e401.failure.status,
    c_429: e429.code,
    c_503: e503.code,
    c_400: e400.code,
    s_400: e400.failure.status,
    q_400: isFilesQuotaError(e400),
    q_401: isFilesQuotaError(e401),
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_file_store_reuse_quota_and_reclaim'
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh117-store-'))
  try {
    const idx = new DeepSeekUploadIndex(path.join(tmpDir, 'files-v3.json'))
    let uploadCalls = 0
    const deletedIds: string[] = []
    const store = new DeepSeekFileStore({
      index: idx,
      now: () => NOW_MS,
      fetch: async (input, init) => {
        const url = String(input)
        if (init?.method === 'POST') {
          uploadCalls += 1
          if (uploadCalls === 2) {
            return fakeResponse(false, 400, { error: { code: 'quota', message: 'storage quota exceeded' } })
          }
          return fakeResponse(true, 200, {
            id: `file-up-${uploadCalls}`,
            type: 'file',
            mime_type: 'image/png',
            size_bytes: uploadCalls === 1 ? 8 : 10,
            created_at: '2023-11-14T22:13:20Z',
            filename: 'dsh-item.png',
          })
        }
        if (init?.method === 'GET' && url.includes('/files?')) {
          return fakeResponse(true, 200, {
            data: [
              { id: 'file-user', type: 'file', mime_type: 'image/png', size_bytes: 5, created_at: '2023-11-14T20:00:00Z', filename: 'manual.png' },
              { id: 'file-old', type: 'file', mime_type: 'image/png', size_bytes: 5, created_at: '2023-11-14T21:00:00Z', filename: 'dsh-old.png' },
              { id: 'file-new', type: 'file', mime_type: 'image/png', size_bytes: 5, created_at: '2023-11-14T22:00:00Z', filename: 'dsh-new.png' },
            ],
            has_more: false,
            last_id: 'file-new',
          })
        }
        if (init?.method === 'DELETE') {
          const fid = decodeURIComponent(url.slice(url.lastIndexOf('/') + 1))
          deletedIds.push(fid)
          return fakeResponse(true, 200, { id: fid, type: 'file_deleted' })
        }
        throw new Error(`unexpected ${init?.method} ${url}`)
      },
    })
    const conn = { baseURL: 'https://api.deepseek.com/anthropic', headers: { 'x-api-key': 'k-s' } }
    const policy = { expiresAfterSeconds: 3600, refreshMarginSeconds: 60, quotaCleanupBatch: 1 }
    const v1 = makeVersion(ATT1, VAR1, 8, 'a.png')
    const [r1a, r1b] = await Promise.all([
      store.ensureUploaded(v1, conn, policy),
      store.ensureUploaded(v1, conn, policy),
    ])
    const r1c = await store.ensureUploaded(v1, conn, policy)
    emit(id, 1, 'store_dedup_and_cache', {
      max_img: MAX_IMAGE_BYTES,
      uploads: uploadCalls,
      same_fid: r1a.record.fileId === r1b.record.fileId,
      r1c_uploaded: r1c.uploaded,
      r1c_fid: r1c.record.fileId,
    })

    const v2 = makeVersion(ATT2, VAR2, 10, 'b.png')
    const r2 = await store.ensureUploaded(v2, conn, policy)
    const rel = await store.release(v1, conn, policy)
    const relAll = await store.releaseAll(conn)
    emit(id, 2, 'store_quota_and_release', {
      r2_fid: r2.record.fileId,
      uploads_after_quota: uploadCalls,
      rel,
      rel_all: relAll,
      deleted: deletedIds,
    })
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_images_and_request_files'
  const conn = resolveAdapterOptions({
    baseURL: 'https://api.deepseek.com/anthropic',
    models: [{ id: 'vis', inputModalities: ['text', 'image'] }],
    maxRequestFilesBytes: 20,
    maxInlineRequestImageBytes: 8,
    maxImagesPerRequest: 4,
    imageOffloadByteQuantum: 1,
    inlineImageOffloadByteQuantum: 1,
    imageOffloadCountQuantum: 1,
  })
  const v1 = makeVersion(ATT1, VAR1, 8, 'pic1.png', true)
  const v2 = makeVersion(ATT2, VAR2, 8, 'pic2.png', false)
  const history = [
    { role: 'user' as const, content: [{ type: 'image' as const, attachment: v1.attachment }, { type: 'image' as const, attachment: v2.attachment }] },
  ]
  const prep = await prepareImages(
    history,
    conn,
    'vis',
    {
      readImageRequest: async (ref) => ref.attachmentId === ATT1 ? v1 : v2,
    } as never,
    () => undefined,
    new AbortController().signal,
  )
  let inlineCode = ''
  let inlineOff = 0
  try {
    inlineImages(prep.messages, prep.versions, conn)
  } catch (e: any) {
    inlineCode = e.code
    inlineOff = e.failure.offloadImages
  }
  let badRoleCode = ''
  try {
    await prepareImages(
      [{ role: 'assistant' as const, content: [{ type: 'image' as const, attachment: v1.attachment }], source: { kind: 'model' as const, model: 'vis' } }],
      conn,
      'vis',
      { readImageRequest: async () => v1 } as never,
      () => undefined,
      new AbortController().signal,
    )
  } catch (e: any) {
    badRoleCode = e.code
  }
  emit(id, 1, 'images_prepare_and_budget', {
    ver_count: prep.versions.size,
    inline_code: inlineCode,
    inline_off: inlineOff,
    bad_role_code: badRoleCode,
  })

  const invalidated: unknown[] = []
  let activities = 0
  let seq = 0
  const rf = new RequestFiles(
    {
      ensureUploaded: async (ver: RequestImageAttachment) => ({
        record: { fileId: DeepSeekFileId(ver.attachment.attachmentId === ATT1 ? 'file-a1' : 'file-a2') },
        uploaded: true,
      }),
      invalidate: async (gens: unknown[]) => {
        seq += 1
        invalidated.push({ seq, count: gens.length, ids: gens.map((g: any) => g.fileId) })
      },
    } as never,
    { baseURL: 'https://api.deepseek.com/anthropic', headers: {} },
    { expiresAfterSeconds: 3600, refreshMarginSeconds: 60, quotaCleanupBatch: 1 },
    5000,
    new AbortController().signal,
    () => { activities += 1 },
  )
  rf.beginAttempt()
  const ids = await prepareFileIds(prep.messages, prep.versions, rf)
  const retry1 = await rf.retry('file_id file-a2 not found')
  const retry2 = await rf.retry('file_id file-a1 expired')
  const diagExact = rf.errorMessage(400, 'bad img', 'invalid image file-a1')
  const diagNon = rf.errorMessage(400, 'other err', 'unrelated')
  const frf = new FileResolutionFailure(new Error('net'))
  emit(id, 2, 'request_files_retry_and_diag', {
    id1: ids.get(ATT1) ?? '',
    id2: ids.get(ATT2) ?? '',
    activities,
    retry1,
    retry2,
    inv: invalidated,
    diag_exact: diagExact,
    diag_non: diagNon,
    frf_name: frf.name,
  })
  console.log(`CASE_PASS|${id}`)
}

await case1()
await case2()
await case3()
await case4()
console.log('ALL_SPEC_PASS|4')
