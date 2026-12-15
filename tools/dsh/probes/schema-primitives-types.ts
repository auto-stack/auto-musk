declare global {
  interface Buffer extends Uint8Array {
    toString(encoding?: string): string
  }
  var Buffer: {
    from(input: ArrayBuffer | SharedArrayBuffer | ArrayBufferView | string, encoding?: string): Buffer
  }
}

import Schema from '@deepseek-ai/schemastery'

class SampleCtor {
  x = 1
}

const sAny = Schema.from(null)
const sLit: Schema<'ok', 'ok', 'plain'> = Schema.from('ok')
const sStr: Schema<string, string, 'plain'> = Schema.from(String)
const sNum: Schema<number, number, 'plain'> = Schema.from(Number)
const sBool: Schema<boolean, boolean, 'plain'> = Schema.from(Boolean)
const sFn: Schema<Function, (...args: any[]) => any, 'plain'> = Schema.from(Function)
const sCls: Schema<SampleCtor, SampleCtor, 'plain'> = Schema.from(SampleCtor)

const sNever: Schema<never> = Schema.never()
const sConst: Schema<42> = Schema.const(42)
const sNat: Schema<number> = Schema.natural()
const sPct: Schema<number> = Schema.percent()
const sStrConstrained: Schema<string> = Schema.string().pattern(/^[a-z]+$/i).min(1).max(8).role('secret', { mask: true })
const sNumConstrained: Schema<number> = Schema.number().min(0.1).max(10).step(0.2).default(0.1).loose()
const sBits: Schema<number, number | ('a' | 'b')[]> = Schema.bitset({ a: 1, b: 2 })
const sIsCtor: Schema<SampleCtor> = Schema.is(SampleCtor)
const sIsName: Schema<any> = Schema.is('SampleCtor')

void sAny
void sLit
void sStr
void sNum
void sBool
void sFn
void sCls
void sNever
void sConst
void sNat
void sPct
void sStrConstrained
void sNumConstrained
void sBits
void sIsCtor
void sIsName

// Compile-time negative checks verified by tsc against RC Schemastery types.
// @ts-expect-error min expects number, not string
Schema.number().min('1')

// @ts-expect-error pattern expects RegExp, not number
Schema.string().pattern(123)

// @ts-expect-error is expects constructor or string, not number
Schema.is(123)
