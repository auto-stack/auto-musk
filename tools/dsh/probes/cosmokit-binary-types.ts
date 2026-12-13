declare global {
  interface Buffer extends Uint8Array {
    toString(encoding?: string): string
  }
  var Buffer: {
    from(input: ArrayBuffer | SharedArrayBuffer | ArrayBufferView | string, encoding?: string): Buffer
  }
}

import {
  is,
  Binary,
  arrayBufferToBase64,
  base64ToArrayBuffer,
  arrayBufferToHex,
  hexToArrayBuffer,
} from './rc/vendor/cosmokit/src/types.ts'

const checkDate: boolean = is('Date', new Date())
const dateGuard: (value: any) => value is Date = is('Date')
const isArrayBuf: boolean = Binary.is(new ArrayBuffer(2))
const isSrc: boolean = Binary.isSource(new Uint8Array(2))
const src: Binary.Source = new Uint8Array(2)
const raw: ArrayBuffer | SharedArrayBuffer = Binary.fromSource(src)
const b64: string = Binary.toBase64(raw)
const fromB64: Binary.Source = Binary.fromBase64(b64)
const hx: string = Binary.toHex(raw)
const fromHx: Binary.Source = Binary.fromHex(hx)
const a1: string = arrayBufferToBase64(raw)
const a2: Binary.Source = base64ToArrayBuffer(a1)
const a3: string = arrayBufferToHex(raw)
const a4: Binary.Source = hexToArrayBuffer(a3)

// @ts-expect-error Binary.isSource requires unknown/any only once checked; toHex rejects string
Binary.toHex('not-a-buffer')

// @ts-expect-error Binary.fromHex expects string
Binary.fromHex(123)

// @ts-expect-error Binary.fromBase64 expects string
Binary.fromBase64(new ArrayBuffer(1))

export {
  checkDate,
  dateGuard,
  isArrayBuf,
  isSrc,
  raw,
  b64,
  fromB64,
  hx,
  fromHx,
  a1,
  a2,
  a3,
  a4,
}
