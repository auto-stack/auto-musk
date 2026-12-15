declare global {
  interface Buffer extends Uint8Array {
    toString(encoding?: string): string
  }
  var Buffer: {
    from(input: ArrayBuffer | SharedArrayBuffer | ArrayBufferView | string, encoding?: string): Buffer
  }
}

import Schema from '@deepseek-ai/schemastery'

const sArr: Schema<string[]> = Schema.array(String)
const sDict: Schema<Record<string, number>> = Schema.dict(Number)
const sTuple: Schema<[(string | undefined)?, (number | undefined)?, ...any[]]> = Schema.tuple([String, Number] as const)
const sObj = Schema.object({
  name: Schema.string().required(),
  count: Schema.number().default(1),
})
const sUnion: Schema<string | number> = Schema.union([String, Number])
const sInter = Schema.intersect([Schema.object({ a: Schema.string() }), Schema.object({ b: Schema.number() })])
const sTf: Schema<string, number> = Schema.transform(String, (s) => s.length)
const sTfPreserve: Schema<string, number> = Schema.transform(String, (s) => s.length, true)
const sDate: Schema<string | Date, Date> = Schema.date()
const sRe: Schema<string | RegExp, RegExp> = Schema.regExp('i')
const sAb = Schema.arrayBuffer()
const sAbTyped: Schema<ArrayBuffer | SharedArrayBuffer | ArrayBufferView, ArrayBufferLike> = sAb
const sAbHex = Schema.arrayBuffer('hex')

sObj.set('extra', Schema.boolean())
sUnion.push(Schema.boolean())

void sAbTyped

void sArr
void sDict
void sTuple
void sObj
void sUnion
void sInter
void sTf
void sTfPreserve
void sDate
void sRe
void sAb
void sAbHex

// @ts-expect-error arrayBuffer encoding only allows 'hex' | 'base64'
Schema.arrayBuffer('utf8')

// @ts-expect-error tuple requires an array of schemas
Schema.tuple('bad')

// @ts-expect-error union requires an array of schemas
Schema.union('bad')
