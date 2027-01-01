// Differential probe for PLAN-265 (`@deepseek-ai/dsh-office-kit`).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { OfficeKit, Config } from './rc/packages/document/office-kit/src/index.ts'
import { OfficeKitError } from './rc/packages/document/office-kit/src/errors.ts'
import { OfficeKitGeneration } from './rc/packages/document/office-kit/src/identity.ts'
import { createEnginePackageResolver } from './rc/packages/document/office-kit/src/locate.ts'
import { readPdf, readPng } from './rc/packages/document/office-kit/src/output.ts'
import { OutputStore } from './rc/packages/document/office-kit/src/outputs.ts'
import { ConversionQueue } from './rc/packages/document/office-kit/src/queue.ts'

const OWNER_DIRECTORY = /^session-[0-9a-f]{24}$/u
const OUTPUT_DIRECTORY = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u

function makeTempPkg(base: string, relDir: string, pkgName: string): string {
  const pkgDir = join(base, relDir, 'node_modules', pkgName)
  mkdirSync(pkgDir, { recursive: true })
  writeFileSync(join(pkgDir, 'package.json'), JSON.stringify({ name: pkgName, version: '1.0.0' }))
  return join(base, relDir, 'index.js')
}

async function case1(tmp: string) {
  const err = new OfficeKitError('timeout', 'timed out')

  const e1 = makeTempPkg(tmp, 'app.asar', 'fake-eng-1')
  const r1 = createEnginePackageResolver(e1)('fake-eng-1')
  const u1Unpacked = r1.includes('.asar.unpacked')

  const e2 = makeTempPkg(tmp, 'app.asar.unpacked', 'fake-eng-2')
  const r2 = createEnginePackageResolver(e2)('fake-eng-2')
  const u2Same = r2.includes('.asar.unpacked') && !r2.includes('.asar.unpacked.unpacked')

  const e3 = makeTempPkg(tmp, 'plain', 'fake-eng-3')
  const r3 = createEnginePackageResolver(e3)('fake-eng-3')
  const u3Plain = !r3.includes('.asar.unpacked')

  const store = new OutputStore(
    { root: join(tmp, 'store'), retentionMs: 60_000, maxBytes: 1024 },
    () => {},
  )
  let saved = ''
  try {
    saved = await store.save('sess-1', 'report.pdf', new Uint8Array([37]))
  } finally {
    await store.dispose()
  }
  const ownerDir = basename(dirname(dirname(saved)))
  const uuidDir = basename(dirname(saved))

  console.log(`TRACE|${JSON.stringify({
    case: 'case_1_errors_locate_and_names',
    step: 1,
    op: 'errors_locate_and_names',
    isErr: err instanceof OfficeKitError,
    code: err.code,
    u1Unpacked,
    u2Same,
    u3Plain,
    ownerDir,
    ownerDirOk: OWNER_DIRECTORY.test(ownerDir),
    uuidOk: OUTPUT_DIRECTORY.test(uuidDir),
    uuidBad: OUTPUT_DIRECTORY.test('NOT-A-UUID'),
  })}`)
  console.log('CASE_PASS|case_1_errors_locate_and_names')
}

async function case2(tmp: string) {
  const sigDir = join(tmp, 'sig')
  mkdirSync(sigDir, { recursive: true })
  const pdfOkPath = join(sigDir, 'ok.pdf')
  const pdfBadPath = join(sigDir, 'bad.pdf')
  const pngOkPath = join(sigDir, 'ok.png')
  const pngBadPath = join(sigDir, 'bad.png')
  writeFileSync(pdfOkPath, Buffer.from([37, 80, 68, 70, 45, 49, 46, 52, 10, 37, 37, 69, 79, 70, 10]))
  writeFileSync(pdfBadPath, Buffer.from([37, 80, 68, 70, 45, 49, 46, 52, 10, 65, 66, 67, 68, 69]))
  writeFileSync(pngOkPath, Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0]))
  writeFileSync(pngBadPath, Buffer.from([]))

  const ac = new AbortController()
  let pdfOk = false
  let pdfBad = false
  let pngOk = false
  let pngBad = false
  try { await readPdf(pdfOkPath, 1024, ac.signal); pdfOk = true } catch { pdfOk = false }
  try { await readPdf(pdfBadPath, 1024, ac.signal); pdfBad = true } catch { pdfBad = false }
  try { await readPng(pngOkPath, 1024, ac.signal); pngOk = true } catch { pngOk = false }
  try { await readPng(pngBadPath, 1024, ac.signal); pngBad = true } catch { pngBad = false }

  console.log(`TRACE|${JSON.stringify({
    case: 'case_2_pdf_and_png_signatures',
    step: 1,
    op: 'pdf_and_png_signatures',
    pdfOk,
    pdfBad,
    pngOk,
    pngBad,
  })}`)
  console.log('CASE_PASS|case_2_pdf_and_png_signatures')
}

async function case3() {
  let badCfgThrew = false
  try {
    new OfficeKit(new Context(), {
      ...Config({}),
      maxSourceBytes: 10,
      maxInputBytes: 20,
      outputDirectory: '/tmp/out',
    })
  } catch {
    badCfgThrew = true
  }
  const q = new ConversionQueue(
    {
      maxConcurrentConversions: 2,
      maxQueuedJobs: 8,
      maxReaders: 32,
      maxSourceBytes: 1024,
      maxBackgroundConversions: 1,
      maxCachedEntries: 4,
      maxCachedBytes: 1024,
      maxSourceEntries: 8,
      maxInputBytes: 512,
    } as never,
    OfficeKitGeneration('gen-1'),
    async () => ({ kind: 'pdf', pdf: new Uint8Array([37]), missingFonts: [] }),
  )
  const res = await q.read({
    extension: 'docx',
    priority: 'foreground',
    source: {
      key: 'k1' as never,
      version: 'v1',
      bytes: 1,
      read: async () => ({ bytes: new Uint8Array([1]), version: 'v1' }),
    },
    operation: { kind: 'pdf' },
  })
  let oversizeCode = ''
  try {
    await q.read({
      extension: 'docx',
      priority: 'foreground',
      source: {
        key: 'k2' as never,
        version: 'v1',
        bytes: 9999,
        read: async () => ({ bytes: new Uint8Array([1]), version: 'v1' }),
      },
      operation: { kind: 'pdf' },
    })
  } catch (e) {
    oversizeCode = e instanceof OfficeKitError ? e.code : String(e)
  }
  await q.dispose()
  console.log(`TRACE|${JSON.stringify({
    case: 'case_3_queue_and_validation',
    step: 1,
    op: 'queue_and_validation',
    gen: res.generation,
    kind: res.kind,
    badCfgThrew,
    oversizeCode,
  })}`)
  console.log('CASE_PASS|case_3_queue_and_validation')
}

const tmp = mkdtempSync(join(tmpdir(), 'dsh-ok-probe-'))
try {
  await case1(tmp)
  await case2(tmp)
  await case3()
  console.log('ALL_SPEC_PASS|3')
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
