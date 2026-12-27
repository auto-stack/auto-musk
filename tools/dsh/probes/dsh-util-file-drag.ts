// Upstream TS behavioral probe for PLAN-151 (`@deepseek-ai/dsh-util-file-drag`).
import { FILE_DRAG_TOKEN_TYPE, resolveDragFileName } from '@deepseek-ai/dsh-util-file-drag'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function case1(): void {
  const cid = 'case_1_mime_and_explicit_extensions'
  emit(cid, 1, 'compatible_and_inferred', {
    tokenType: FILE_DRAG_TOKEN_TYPE,
    jpegKeep: resolveDragFileName({ name: 'photo.jpeg', mediaType: 'image/jpeg' }),
    jpegUpperWithParams: resolveDragFileName({ name: 'photo.JPEG', mediaType: 'IMAGE/JPEG; charset=utf-8' }),
    cjkInfer: resolveDragFileName({ name: '报告', mediaType: 'application/pdf' }),
    defaultName: resolveDragFileName({ mediaType: 'application/pdf' }),
  })
  emit(cid, 2, 'conflict_explicit_and_unknown', {
    conflictReplace: resolveDragFileName({ name: 'report.png', mediaType: 'application/pdf' }),
    explicitDot: resolveDragFileName({ name: 'report.pdf', mediaType: 'application/pdf', outputExtension: '.bin' }),
    explicitBare: resolveDragFileName({ name: 'report', mediaType: 'application/pdf', outputExtension: 'b!i#n_2-x' }),
    unknownKeep: resolveDragFileName({ name: 'custom.asset', mediaType: 'application/x-custom' }),
    unknownBare: resolveDragFileName({ name: 'custom', mediaType: 'application/x-custom' }),
  })
  console.log(`CASE_PASS|${cid}`)
}

function case2(): void {
  const cid = 'case_2_sanitization_and_reserved_names'
  emit(cid, 1, 'sanitize_and_trim', {
    dotsSpaces: resolveDragFileName({ name: '  .. ', mediaType: '' }),
    traversal: resolveDragFileName({ name: '../../report.pdf', mediaType: 'application/pdf' }),
    illegalAndCtrl: resolveDragFileName({ name: 'a<b>c:d\x01e.txt', mediaType: 'text/plain' }),
  })
  emit(cid, 2, 'windows_reserved_names', {
    conPdf: resolveDragFileName({ name: 'CON.pdf', mediaType: 'application/pdf' }),
    nulBare: resolveDragFileName({ name: 'nul', mediaType: 'application/x-custom' }),
    comSuper: resolveDragFileName({ name: 'COM².txt', mediaType: 'text/plain' }),
    lpt9: resolveDragFileName({ name: 'lpt9.log', mediaType: 'text/plain' }),
    safeCom0: resolveDragFileName({ name: 'com0.txt', mediaType: 'text/plain' }),
  })
  console.log(`CASE_PASS|${cid}`)
}

function case3(): void {
  const cid = 'case_3_utf8_byte_truncation'
  const enc = new TextEncoder()
  const asciiOut = resolveDragFileName({ name: `${'a'.repeat(500)}.pdf`, mediaType: 'application/pdf' })
  const cjkOut = resolveDragFileName({ name: `${'图'.repeat(90)}.pdf`, mediaType: 'application/pdf' })
  const emojiOut = resolveDragFileName({ name: `${'😀'.repeat(100)}.pdf`, mediaType: 'application/pdf' })
  const longExtOut = resolveDragFileName({ name: 'file', mediaType: 'application/x-custom', outputExtension: 'e'.repeat(50) })
  emit(cid, 1, 'ascii_and_long_ext', {
    asciiOut,
    asciiBytes: enc.encode(asciiOut).length,
    longExtOut,
    longExtBytes: enc.encode(longExtOut).length,
  })
  emit(cid, 2, 'multibyte_boundaries', {
    cjkOut,
    cjkBytes: enc.encode(cjkOut).length,
    emojiOut,
    emojiBytes: enc.encode(emojiOut).length,
  })
  console.log(`CASE_PASS|${cid}`)
}

case1()
case2()
case3()
console.log('ALL_SPEC_PASS|3')
