import assert from 'node:assert/strict'
import vm from 'node:vm'
import {
  is,
  Binary,
  arrayBufferToBase64,
  base64ToArrayBuffer,
  arrayBufferToHex,
  hexToArrayBuffer,
} from './rc/vendor/cosmokit/src/types.ts'

function tagOf(value: unknown): string {
  return Object.prototype.toString.call(value).slice(8, -1)
}

function bytesOf(source: ArrayBuffer | SharedArrayBuffer | ArrayBufferView): number[] {
  if (ArrayBuffer.isView(source)) {
    return Array.from(new Uint8Array(source.buffer, source.byteOffset, source.byteLength))
  }
  return Array.from(new Uint8Array(source))
}

function runCase1() {
  const c = 'case_1_is_predicates'
  const isDate = is('Date')
  const ab = new Uint8Array([1, 2]).buffer
  const sab = new SharedArrayBuffer(2)
  new Uint8Array(sab).set([3, 4])
  const u8 = new Uint8Array(ab)
  const crossRealmDate = vm.runInNewContext('new Date(1000)')
  const tagged = { [Symbol.toStringTag]: 'Date' }

  const results: boolean[] = [
    is('Date', undefined),
    is('Date', null),
    is('Boolean', false),
    is('Number', 0),
    is('String', ''),
    is('String', 'abc'),
    is('Number', 123),
    is('Boolean', true),
    isDate(new Date(0)),
    isDate({}),
    is('Date', crossRealmDate),
    is('Date', tagged),
    is('RegExp', /abc/i),
    is('URL', new URL('https://example.com')),
    is('Object', []),
    is('Object', Object.create(null)),
    is('Object', 'abc'),
    is('ArrayBuffer', ab),
    is('SharedArrayBuffer', sab),
    is('Uint8Array', u8),
    is('ArrayBuffer', u8),
    is('Undefined', undefined),
    isDate(undefined),
  ]

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'is_predicates',
        results,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function runCase2() {
  const c = 'case_2_binary_source_and_views'
  const ab = new Uint8Array([10, 20, 30, 40, 50, 60]).buffer
  const sab = new SharedArrayBuffer(4)
  new Uint8Array(sab).set([70, 80, 90, 100])
  const sub = new Uint8Array(ab, 1, 3)
  const dv = new DataView(ab, 2, 2)
  const sabView = new Uint8Array(sab, 1, 2)
  const buf = Buffer.from([1, 2, 3])

  const flags: boolean[] = [
    Binary.is(ab),
    Binary.is(sab),
    Binary.is(sub),
    Binary.is(dv),
    Binary.is(buf),
    Binary.isSource(ab),
    Binary.isSource(sab),
    Binary.isSource(sub),
    Binary.isSource(dv),
    Binary.isSource(buf),
    Binary.isSource({}),
    Binary.isSource('AQI='),
  ]

  const sameSab = Binary.fromSource(sab) === sab
  const sameAb = Binary.fromSource(ab) === ab
  const s1 = Binary.fromSource(sub)
  const s2 = Binary.fromSource(dv)
  const s3 = Binary.fromSource(sabView)

  new Uint8Array(ab)[1] = 99
  new Uint8Array(sab)[1] = 88
  const s1_after = bytesOf(s1)
  const ab_after = bytesOf(Binary.fromSource(ab))
  const s3_after = bytesOf(s3)
  const sab_after = bytesOf(Binary.fromSource(sab))

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'binary_source',
        flags,
        same_sab: sameSab,
        same_ab: sameAb,
        s1_tag: tagOf(s1),
        s1_bytes: bytesOf(s1),
        s2_bytes: bytesOf(s2),
        s3_tag: tagOf(s3),
        s3_bytes: bytesOf(s3),
        s1_after,
        ab_after,
        s3_after,
        sab_after,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function runCase3() {
  const c = 'case_3_base64_hex_and_env_branches'
  const ab12 = new Uint8Array([1, 2]).buffer
  const ab6 = new Uint8Array([10, 20, 30, 40, 50, 60]).buffer
  const sub = new Uint8Array(ab6, 1, 3)
  const ab0fff = new Uint8Array([0, 15, 255]).buffer
  const ab4 = new Uint8Array([10, 20, 30, 40]).buffer
  const sub2 = new Uint8Array(ab4, 1, 2)

  const n_b64_12 = Binary.toBase64(ab12)
  const n_b64_sub = Binary.toBase64(Binary.fromSource(sub))
  const n_from_b64_ok = Binary.fromBase64('AQI=')
  const n_from_b64_unpad = Binary.fromBase64('AQI')
  const n_from_b64_bad = Binary.fromBase64('!!!')
  const n_from_b64_hello = Binary.fromBase64('SGVsbG8=')
  const n_hex_0fff = Binary.toHex(ab0fff)
  const n_hex_sub = Binary.toHex(Binary.fromSource(sub2))
  const n_from_hex_ok = Binary.fromHex('000fff')
  const n_from_hex_inv = Binary.fromHex('ff1z22')
  const n_from_hex_odd = Binary.fromHex('abc')

  const n_b64_urlsafe = ['-_8=', '____', '+/8=', '////', '---___', 'ab!cd', 'AQ=A', '😀AQI=', 'AQ😀I='].map(s =>
    Binary.toHex(Binary.fromBase64(s)),
  )
  const n_hex_edges = [' a-1+f', '0x10', '-f', '+f', 'a😀b', '😀a', '00😀ff', '-1'].map(s =>
    Binary.toHex(Binary.fromHex(s)),
  )

  const alias_b64 = arrayBufferToBase64(ab12)
  const alias_from_b64 = base64ToArrayBuffer('AQI=')
  const alias_hex = arrayBufferToHex(ab0fff)
  const alias_from_hex = hexToArrayBuffer('000fff')

  const savedBuffer = (globalThis as any).Buffer
  let fb_b64_12: string
  let fb_from_b64_ok: Binary.Source
  let fb_from_b64_ws: Binary.Source
  let fb_b64_err = false
  let fb_from_hex_inv: Binary.Source
  let fb_from_hex_zz: Binary.Source
  let fb_from_hex_odd: Binary.Source
  let fb_b64_std: string[] = []
  let fb_b64_errs: boolean[] = []
  let fb_hex_edges: string[] = []
  try {
    ;(globalThis as any).Buffer = undefined
    fb_b64_12 = Binary.toBase64(ab12)
    fb_from_b64_ok = Binary.fromBase64('AQI=')
    fb_from_b64_ws = Binary.fromBase64(' A Q\nI = ')
    try {
      Binary.fromBase64('!!!')
    } catch {
      fb_b64_err = true
    }
    fb_from_hex_inv = Binary.fromHex('ff1z22')
    fb_from_hex_zz = Binary.fromHex('zz')
    fb_from_hex_odd = Binary.fromHex('abc')
    fb_b64_std = ['+/8=', '////', 'AQ'].map(s => Binary.toHex(Binary.fromBase64(s)))
    fb_b64_errs = ['-_8=', '____', 'AQ=A', 'AQI=extra', 'A', '😀AQI='].map(s => {
      try {
        Binary.fromBase64(s)
        return false
      } catch {
        return true
      }
    })
    fb_hex_edges = [' a-1+f', '0x10', '0X10', '-f', '+f', ' f', '\tf', '\u00a0f', '\ufeffa', 'a😀b', '😀a', '00😀ff', '-1', 'f-1', '1-f'].map(s =>
      Binary.toHex(Binary.fromHex(s)),
    )
  } finally {
    ;(globalThis as any).Buffer = savedBuffer
  }

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'base64_hex_env',
        n_b64_12,
        n_b64_sub,
        n_b64_ok_tag: tagOf(n_from_b64_ok),
        n_b64_ok: bytesOf(n_from_b64_ok),
        n_b64_unpad: bytesOf(n_from_b64_unpad),
        n_b64_bad: bytesOf(n_from_b64_bad),
        n_b64_hello: bytesOf(n_from_b64_hello),
        n_b64_urlsafe,
        n_hex_0fff,
        n_hex_sub,
        n_from_hex_ok: bytesOf(n_from_hex_ok),
        n_from_hex_inv: bytesOf(n_from_hex_inv),
        n_from_hex_odd: bytesOf(n_from_hex_odd),
        n_hex_edges,
        alias_b64,
        alias_from_b64: bytesOf(alias_from_b64),
        alias_hex,
        alias_from_hex: bytesOf(alias_from_hex),
        fb_b64_12,
        fb_b64_ok_tag: tagOf(fb_from_b64_ok),
        fb_b64_ok: bytesOf(fb_from_b64_ok),
        fb_b64_ws: bytesOf(fb_from_b64_ws),
        fb_b64_err,
        fb_b64_std,
        fb_b64_errs,
        fb_hex_inv_tag: tagOf(fb_from_hex_inv),
        fb_hex_inv: bytesOf(fb_from_hex_inv),
        fb_hex_zz: bytesOf(fb_from_hex_zz),
        fb_hex_odd: bytesOf(fb_from_hex_odd),
        fb_hex_edges,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function schemaArrayBufferDecode(input: unknown, mode: 'base64' | 'hex') {
  if (Binary.isSource(input)) {
    return Binary.fromSource(input)
  }
  if (typeof input === 'string') {
    if (mode === 'base64') return Binary.fromBase64(input)
    if (mode === 'hex') return Binary.fromHex(input)
  }
  throw new TypeError('invalid arrayBuffer')
}

function runCase4() {
  const c = 'case_4_schemastery_arraybuffer_consumer'
  const ab4 = new Uint8Array([10, 20, 30, 40]).buffer
  const sub = new Uint8Array(ab4, 1, 2)
  const decView = schemaArrayBufferDecode(sub, 'base64')
  const decB64 = schemaArrayBufferDecode('SGVsbG8=', 'base64')
  const decHex = schemaArrayBufferDecode('deadbeef', 'hex')

  const abFmt = new Uint8Array([255, 1, 2]).buffer
  const fmtB64 = Binary.toBase64(abFmt)
  const fmtHex = Binary.toHex(abFmt)

  let invalidThrew = false
  try {
    schemaArrayBufferDecode({}, 'base64')
  } catch {
    invalidThrew = true
  }
  assert.equal(invalidThrew, true)

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'schemastery_consumer',
        dec_view_tag: tagOf(decView),
        dec_view: bytesOf(decView),
        dec_b64: bytesOf(decB64),
        dec_hex: bytesOf(decHex),
        fmt_b64: fmtB64,
        fmt_hex: fmtHex,
        invalid_threw: invalidThrew,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

runCase1()
runCase2()
runCase3()
runCase4()
console.log('ALL_SPEC_PASS|4')
