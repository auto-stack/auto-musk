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

// @ts-expect-error hyphenate requires string
hyphenate(123)

// @ts-expect-error Time.parseTime returns number, not string
const badTime: string = Time.parseTime('1s')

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
  badTime,
}
