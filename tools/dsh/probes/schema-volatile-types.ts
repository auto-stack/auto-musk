declare global {
  interface Buffer extends Uint8Array {
    toString(encoding?: string): string
  }
  var Buffer: {
    from(input: ArrayBuffer | SharedArrayBuffer | ArrayBufferView | string, encoding?: string): Buffer
  }
}

import Schema from '@deepseek-ai/schemastery'
import { type Volatile } from '@deepseek-ai/cosmokit'

export const Config = Schema.object({
  fixed: Schema.string().default('fixed'),
  title: Schema.string().default('hello').volatile(),
  optional: Schema.string().volatile(),
  nested: Schema.object({ count: Schema.number().min(0).volatile().default(1) }).default({}),
  group: Schema.object({ list: Schema.array(Schema.string()) }).default({ list: [] }).volatile(),
})

type Exact<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false
function assertType<_T extends true>() {}

const parsed = Config({})
assertType<Exact<typeof parsed.title, Volatile<string>>>()
assertType<Exact<typeof parsed.optional, Volatile<string | undefined>>>()
assertType<Exact<typeof parsed.nested.count, Volatile<number>>>()

const liveText = Schema.string().volatile().description('Live text').default('text')()
assertType<Exact<ReturnType<typeof liveText.get>, string>>()

const reqText = Schema.string().required().volatile()('text')
assertType<Exact<ReturnType<typeof reqText.get>, string>>()

// Negative compile-time assertions verifying SchemaMode / SchemaOutput / SetRequired:
// @ts-expect-error default string volatile returns Volatile<string>, not Volatile<number>
assertType<Exact<typeof parsed.title, Volatile<number>>>()
// @ts-expect-error un-defaulted non-required volatile includes undefined
assertType<Exact<typeof parsed.optional, Volatile<string>>>()
// @ts-expect-error volatile().required(false) clears defined mode
const unreqText: string = Schema.string().required().volatile().required(false)('x').get()
void unreqText
