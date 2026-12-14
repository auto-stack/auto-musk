declare global {
  interface Buffer extends Uint8Array {
    toString(encoding?: string): string
  }
  var Buffer: {
    from(input: ArrayBuffer | SharedArrayBuffer | ArrayBufferView | string, encoding?: string): Buffer
  }
}

import {
  Binary,
  Time,
  arrayBufferToBase64,
  arrayBufferToHex,
  base64ToArrayBuffer,
  camelCase,
  camelize,
  capitalize,
  clone,
  contain,
  createVolatile,
  deduplicate,
  deepEqual,
  defineProperty,
  difference,
  filterKeys,
  formatProperty,
  hexToArrayBuffer,
  hyphenate,
  intersection,
  is,
  isNonNullable,
  isNullable,
  isPlainObject,
  isVolatile,
  makeArray,
  mapValues,
  noop,
  omit,
  paramCase,
  pick,
  remove,
  sanitize,
  snakeCase,
  trimSlash,
  uncapitalize,
  union,
  updateVolatile,
  valueMap,
  volatileEntries,
  type Awaitable,
  type Dict,
  type Extract,
  type Get,
  type Intersect,
  type MaybeArray,
  type Promisify,
  type Volatile,
  type VolatileSnapshot,
} from './rc/vendor/cosmokit/src/index.ts'

const d1: Dict<number> = { a: 1 }
const a1: Awaitable<string> = Promise.resolve('ok')
const bs: Binary.Source = new Uint8Array([1, 2])
const v1: Volatile<string> = createVolatile('x')
const vs: VolatileSnapshot<string> = v1.get()
const hLit: hyphenate<'fooBar'> = 'foo-bar'
const cLit: camelize<'foo-bar'> = 'fooBar'
const h1: string = hyphenate('fooBar')
const c1: string = camelize('foo-bar')
const t1: number = Time.parseTime('1s')
const eq1: boolean = deepEqual(d1, clone(d1), true)
const isDatePred = is('Date')
const p1: Promisify<number> = Promise.resolve(42)
const ma1: MaybeArray<number> = [1, 2]
const ma2: MaybeArray<number> = 3
type SampleRec = { a: number; b: { c: string } }
const g1: Get<SampleRec, 'b'> = { c: 'hello' }
const gMissing: Get<SampleRec, 'missing'> = undefined as never
const ex1: Extract<string | number, string, number> = 7
const isec: Intersect<{ l: string } | { r: number }> = { l: 'x', r: 1 }

// @ts-expect-error hyphenate requires string
hyphenate(123)

// @ts-expect-error Time.parseTime returns number, not string
const badTime: string = Time.parseTime('1s')

// @ts-expect-error Promisify<number> rejects string promise
const badProm: Promisify<number> = Promise.resolve('nope')

// @ts-expect-error MaybeArray<number> rejects string element
const badMa: MaybeArray<number> = ['x']

export {
  Binary,
  Time,
  arrayBufferToBase64,
  arrayBufferToHex,
  base64ToArrayBuffer,
  camelCase,
  camelize,
  capitalize,
  clone,
  contain,
  createVolatile,
  deduplicate,
  deepEqual,
  defineProperty,
  difference,
  filterKeys,
  formatProperty,
  hexToArrayBuffer,
  hyphenate,
  intersection,
  is,
  isNonNullable,
  isNullable,
  isPlainObject,
  isVolatile,
  makeArray,
  mapValues,
  noop,
  omit,
  paramCase,
  pick,
  remove,
  sanitize,
  snakeCase,
  trimSlash,
  uncapitalize,
  union,
  updateVolatile,
  valueMap,
  volatileEntries,
  d1,
  a1,
  bs,
  vs,
  hLit,
  cLit,
  h1,
  c1,
  t1,
  eq1,
  isDatePred,
  p1,
  ma1,
  ma2,
  g1,
  gMissing,
  ex1,
  isec,
  badTime,
  badProm,
  badMa,
}
