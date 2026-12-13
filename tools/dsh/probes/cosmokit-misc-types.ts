import type {
  Dict,
  Get,
  Extract,
  MaybeArray,
  Promisify,
  Awaitable,
  Intersect,
} from './rc/vendor/cosmokit/src/misc.ts'

// 1. Dict<T, K>: string/symbol keyed dictionary
const symKey = Symbol('dict')
const dStr: Dict<number> = { a: 1, b: 2 }
const dSym: Dict<string, typeof symKey> = { [symKey]: 'ok' }
// @ts-expect-error number value cannot be assigned to Dict<string>
const dBadVal: Dict<string> = { a: 123 }
// @ts-expect-error object key type cannot be number in Dict<T, K>
const dBadKey: Dict<number, boolean> = { true: 1 }

// 2. Get<T, K>: present key returns property type, missing key returns never
type SampleRec = { host: string; port: number }
const gHost: Get<SampleRec, 'host'> = 'localhost'
const gMissingCheck: [Get<SampleRec, 'missing'>] extends [never] ? true : false = true
// @ts-expect-error missing key produces `never`, cannot accept string
const gMissingFail: Get<SampleRec, 'missing'> = 'bad'

// 3. Extract<S, T, U>: matches subtype and produces U, otherwise never
const exMatch: Extract<'a' | 'b' | 1, string, number> = 42
const exNeverCheck: [Extract<number, string>] extends [never] ? true : false = true
// @ts-expect-error non-matching Extract produces `never`
const exBad: Extract<number, string> = 123

// 4. MaybeArray<T>: avoids double-wrapping arrays
const maOne: MaybeArray<number> = 1
const maList: MaybeArray<number> = [1, 2]
const maAlready: MaybeArray<number[]> = [3, 4]
// @ts-expect-error array is not double-wrapped into number[][]
const maNoDoubleWrap: MaybeArray<number[]> = [[3]]
// @ts-expect-error string element cannot satisfy MaybeArray<number>
const maBadElem: MaybeArray<number> = 'nope'

// 5. Promisify<T>: wraps value and unwraps already-Promise T
const prVal: Promisify<number> = Promise.resolve(7)
const prFlat: Promisify<Promise<number>> = Promise.resolve(8)
// @ts-expect-error Promise<string> cannot satisfy Promisify<number>
const prBad: Promisify<number> = Promise.resolve('bad')

// 6. Awaitable<T>: value or Promise<T> without Promise<Promise<T>>
const awSync: Awaitable<string> = 'ready'
const awAsync: Awaitable<string> = Promise.resolve('ready')
// @ts-expect-error number cannot satisfy Awaitable<string>
const awBad: Awaitable<string> = 99

// 7. Intersect<U>: union converted to intersection (must satisfy both members)
type LeftPart = { left: string }
type RightPart = { right: number }
const both: Intersect<LeftPart | RightPart> = { left: 'ok', right: 1 }
// @ts-expect-error partial object missing `right` fails Intersect<LeftPart | RightPart>
const missingRight: Intersect<LeftPart | RightPart> = { left: 'only-left' }

void [dStr, dSym, dBadVal, dBadKey, gHost, gMissingCheck, gMissingFail, exMatch, exNeverCheck, exBad, maOne, maList, maAlready, maNoDoubleWrap, maBadElem, prVal, prFlat, prBad, awSync, awAsync, awBad, both, missingRight]
