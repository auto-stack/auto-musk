// Upstream TS behavioral probe for PLAN-154 (`@deepseek-ai/dsh-plugin-detail`).
import {
  DetailFailure,
  NPM_FILE_SOURCES,
  README_NAMES,
  detailImage,
  detailImageResponse,
  encodePath,
  fetchBody,
  joinPath,
  languageChain,
  markdownOf,
  npmFileSourceOrder,
  npmFiles,
  readPackageDocument,
  readmeByName,
  readmeName,
} from '@deepseek-ai/dsh-plugin-detail'
import type { DetailFiles } from '@deepseek-ai/dsh-plugin-detail'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

const enc = new TextEncoder()

function memFiles(entries: Record<string, string>, maxErrPath?: string): DetailFiles {
  return {
    key: 'mem:test',
    async read(path, maxBytes) {
      if (path === maxErrPath) throw new DetailFailure('too-large', `${path} exceeds ${String(maxBytes)} bytes`)
      const v = entries[path]
      return v === undefined ? undefined : enc.encode(v)
    },
    async readme(dir, maxBytes, signal) {
      return readmeByName((p, m, s) => this.read(p, m, s), dir, maxBytes, signal)
    },
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_language_markdown_and_images'
  let badLang = ''
  try { languageChain('not_a_lang!') } catch (e) { badLang = (e as Error).message }
  emit(cid, 1, 'language_and_markdown', {
    zhChain: languageChain('zh-Hant-HK'),
    enChain: languageChain('EN'),
    badLang,
    mdStripped: markdownOf(enc.encode('\uFEFF---\ntitle: Test\n---\n# Heading\nBody')),
    mdUnclosed: markdownOf(enc.encode('---\nno close\n# Still here')),
  })

  emit(cid, 2, 'detail_images_and_responses', {
    relImg: detailImage('docs/guide.md', '../assets/shot%201.PNG?v=2#top'),
    rootImg: detailImage('docs/guide.md', '/logo.svg'),
    escapeImg: detailImage('docs/guide.md', '../../outside.png') ?? null,
    badPct: detailImage('docs/guide.md', '%E0%A4%A.png') ?? null,
    badType: detailImage('docs/guide.md', 'script.js') ?? null,
    respOk: (() => {
      const r = detailImageResponse({ bytes: new Uint8Array([1, 2, 3]), mediaType: 'image/svg+xml' }, 'public, max-age=60')
      return {
        status: r.status,
        ct: r.headers.get('content-type'),
        cc: r.headers.get('cache-control'),
        nosniff: r.headers.get('x-content-type-options'),
        csp: r.headers.get('content-security-policy'),
      }
    })(),
    resp404: (() => {
      const r = detailImageResponse(undefined, 'public')
      return { status: r.status, cc: r.headers.get('cache-control') }
    })(),
    resp413: (() => {
      const r = detailImageResponse('too-large', 'public')
      return { status: r.status, cc: r.headers.get('cache-control') }
    })(),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_read_package_document'
  const sig = new AbortController().signal
  const files1 = memFiles({
    'pkg/locale/zh-CN.json': JSON.stringify({ meta: { detail: 'docs/zh.md' } }),
    'pkg/docs/zh.md': '---\ntitle: x\n---\n中文文档',
    'pkg/README.md': 'Fallback readme',
  })
  const d1 = await readPackageDocument(files1, 'pkg', languageChain('zh-CN'), 1024, sig)

  const files2 = memFiles({
    'locale/en.json': JSON.stringify({ meta: {} }),
    'readme.md': '# Root Readme',
  })
  const d2 = await readPackageDocument(files2, '', languageChain('fr'), 1024, sig)

  emit(cid, 1, 'locale_and_readme_selection', { d1, d2 })

  const filesBad = memFiles({
    'locale/en.json': JSON.stringify({ meta: { detail: '../escape.md' } }),
  })
  let errEscape = { reason: '', msg: '' }
  try { await readPackageDocument(filesBad, '', ['en'], 1024, sig) } catch (e) {
    if (e instanceof DetailFailure) errEscape = { reason: e.reason, msg: e.message }
  }

  const filesMissing = memFiles({
    'locale/en.json': JSON.stringify({ meta: { detail: 'docs/missing.md' } }),
  })
  let errMissing = { reason: '', msg: '' }
  try { await readPackageDocument(filesMissing, '', ['en'], 1024, sig) } catch (e) {
    if (e instanceof DetailFailure) errMissing = { reason: e.reason, msg: e.message }
  }

  emit(cid, 2, 'document_failures', { errEscape, errMissing })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_readme_order_and_cdn_fetch'
  emit(cid, 1, 'readme_encode_and_cdn_order', {
    readmeNames: [...README_NAMES],
    npmSources: [...NPM_FILE_SOURCES],
    picked1: readmeName(['README', 'readme.md', 'README.md']),
    picked2: readmeName(['ReadMe.MD', 'README.MD']),
    pickedNone: readmeName(['index.md']) ?? null,
    encoded: encodePath('docs/a b/图.md'),
    joinedRoot: joinPath('', 'README.md'),
    joinedSub: joinPath('pkg/sub', 'README.md'),
    cdnOrder: npmFileSourceOrder(['jsdelivr', 'unpkg', 'npmmirror'], ['npmmirror', 'bogus', 'jsdelivr']),
  })

  // Test fetchBody & npmFiles with mocked global fetch
  const origFetch = globalThis.fetch
  const requested: string[] = []
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    requested.push(url)
    if (url === 'https://cdn.example/redir') {
      return new Response(null, { status: 302, headers: { location: '/final.txt' } })
    }
    if (url === 'https://cdn.example/final.txt') {
      return new Response('hello', { status: 200 })
    }
    if (url === 'https://cdn.example/cross') {
      return new Response(null, { status: 302, headers: { location: 'https://other.example/x' } })
    }
    if (url.startsWith('https://cdn.jsdelivr.net/')) {
      return new Response('err', { status: 500 })
    }
    if (url.startsWith('https://unpkg.com/')) {
      return new Response('from-unpkg', { status: 200 })
    }
    return new Response('not found', { status: 404 })
  }) as typeof fetch
  try {
    const ac = new AbortController()
    const opts = { timeoutMs: 5000, lifetime: ac.signal }
    const b1 = await fetchBody('https://cdn.example/redir', 100, ac.signal, opts)
    const bCross = await fetchBody('https://cdn.example/cross', 100, ac.signal, opts)
    const nf = npmFiles('@scope/pkg', '1.2.3', ['jsdelivr', 'unpkg'], opts)
    const npmBytes = await nf.read('docs/a b.md', 100, ac.signal)
    const dec = new TextDecoder()
    emit(cid, 2, 'fetch_redirects_and_npm_failover', {
      b1Ok: b1.ok,
      b1Text: b1.ok ? dec.decode(b1.bytes) : '',
      bCrossOk: bCross.ok,
      bCrossStatus: bCross.ok ? 200 : bCross.status,
      npmKey: nf.key,
      npmText: npmBytes ? dec.decode(npmBytes) : '',
      requested,
    })
  } finally {
    globalThis.fetch = origFetch
  }
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  console.log('ALL_SPEC_PASS|3')
}

main().catch((err) => { console.error(err); process.exit(1) })
