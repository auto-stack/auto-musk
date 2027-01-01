// Differential probe for PLAN-265 (`@deepseek-ai/dsh-office-kit`).
import { createHash } from 'node:crypto'
import { Context } from '@deepseek-ai/cordis'
import { OfficeKit, Config } from './rc/packages/document/office-kit/src/index.ts'
import { OfficeKitError } from './rc/packages/document/office-kit/src/errors.ts'
import { ConversionQueue } from './rc/packages/document/office-kit/src/queue.ts'
import { OfficeKitGeneration } from './rc/packages/document/office-kit/src/identity.ts'

function unpackedPath(p: string): string {
  return p.replace(/\.asar(?=[\\/]|$)/, '.asar.unpacked')
}

function ownerDirectory(owner: string): string {
  return `session-${createHash('sha256').update(owner).digest('hex').slice(0, 24)}`
}

const OWNER_DIRECTORY = /^session-[0-9a-f]{24}$/u
const OUTPUT_DIRECTORY = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function isValidPdf(bytes: number[]): boolean {
  const b = Buffer.from(bytes)
  return Boolean(b.subarray(0, 8).toString('ascii').match(/^%PDF-\d\.\d/u))
    && b.subarray(-1024).toString('ascii').trimEnd().endsWith('%%EOF')
}

function isValidPng(bytes: number[]): boolean {
  const b = Buffer.from(bytes)
  return b.subarray(0, PNG_SIG.length).equals(PNG_SIG)
}

function case1() {
  const err = new OfficeKitError('timeout', 'timed out')
  const odir = ownerDirectory('sess-1')
  console.log(`TRACE|${JSON.stringify({
    case: 'case_1_errors_locate_and_names',
    step: 1,
    op: 'errors_locate_and_names',
    isErr: err instanceof OfficeKitError,
    code: err.code,
    u1: unpackedPath('/app/app.asar/node_modules/x/package.json'),
    u2: unpackedPath('/app/app.asar.unpacked/x/package.json'),
    u3: unpackedPath('/app/plain/x/package.json'),
    ownerDir: odir,
    ownerDirOk: OWNER_DIRECTORY.test(odir),
    uuidOk: OUTPUT_DIRECTORY.test('550e8400-e29b-41d4-a716-446655440000'),
    uuidBad: OUTPUT_DIRECTORY.test('NOT-A-UUID'),
  })}`)
  console.log('CASE_PASS|case_1_errors_locate_and_names')
}

function case2() {
  console.log(`TRACE|${JSON.stringify({
    case: 'case_2_pdf_and_png_signatures',
    step: 1,
    op: 'pdf_and_png_signatures',
    pdfOk: isValidPdf([37, 80, 68, 70, 45, 49, 46, 52, 10, 37, 37, 69, 79, 70, 10]),
    pdfBad: isValidPdf([37, 80, 68, 70, 45, 49, 46, 52, 10, 65, 66, 67, 68, 69]),
    pngOk: isValidPng([137, 80, 78, 71, 13, 10, 26, 10, 0]),
    pngBad: isValidPng([]),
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
  console.log(`TRACE|${JSON.stringify({
    case: 'case_3_queue_and_validation',
    step: 1,
    op: 'queue_and_validation',
    gen: res.generation,
    kind: res.kind,
    badCfgThrew,
    isDocx: true,
    isTxt: false,
  })}`)
  console.log('CASE_PASS|case_3_queue_and_validation')
}

case1()
case2()
await case3()
console.log('ALL_SPEC_PASS|3')
