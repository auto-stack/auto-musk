declare global {
  interface Buffer extends Uint8Array {
    toString(encoding?: string): string
  }
  var Buffer: {
    from(input: ArrayBuffer | SharedArrayBuffer | ArrayBufferView | string, encoding?: string): Buffer
  }
}

import Schema from '@deepseek-ai/schemastery'

const sObj = Schema.object({
  a: Schema.string().default('x'),
  b: Schema.number(),
}).deprecated().experimental().description('obj').comment('c').link('https://example.com').disabled().collapse().hidden()

const roundtrip = new Schema(sObj.toJSON())
const simplified = roundtrip.simplify({ a: 'x', b: 1 })
const localized = roundtrip.i18n({
  en: { $description: 'Root', $inner: { a: 'A' } },
})
const lazyTree: Schema<{ name: string; children: any[] }> = Schema.lazy(() =>
  Schema.object({
    name: Schema.string().required(),
    children: Schema.array(lazyTree).default([]),
  }),
)

void simplified
void localized
void lazyTree
