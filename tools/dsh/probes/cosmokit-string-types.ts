import {
  capitalize,
  uncapitalize,
  camelCase,
  paramCase,
  snakeCase,
  camelize,
  hyphenate,
  formatProperty,
  trimSlash,
  sanitize,
} from './rc/vendor/cosmokit/src/string.ts'

type Equal<X, Y> = (<T>() => T extends X ? 1 : 2) extends (<T>() => T extends Y ? 1 : 2) ? true : false
function assertType<T extends true>() {}

// Direct assertions on camelize<S> and hyphenate<S> recursive template literal types
// (which exercise internal Letter.LowerToUpper, UpperToLower, Upper, Lower, ToUpper, ToLower).
assertType<Equal<camelize<'foo-bar-baz'>, 'fooBarBaz'>>()
assertType<Equal<camelize<'x_y'>, 'x_y'>>()
assertType<Equal<camelize<'a-b-c'>, 'aBC'>>()
assertType<Equal<hyphenate<'AB'>, '-a-b'>>()
assertType<Equal<hyphenate<'fooBar'>, 'foo-bar'>>()
assertType<Equal<hyphenate<'a-b'>, 'a-b'>>()

const sCap: string = capitalize('abc')
const sUncap: string = uncapitalize('Abc')
const sCamel: string = camelCase('a-b')
const sParam: string = paramCase('aB')
const sSnake: string = snakeCase('aB')
const sCamelize: string = camelize('a-b')
const sHyphenate: string = hyphenate('aB')
const sProp1: string = formatProperty('foo')
const sProp2: string = formatProperty(0)
const sPropNumF64: string = formatProperty(1.5)
const sPropNegZero: string = formatProperty(-0)
const sPropNaN: string = formatProperty(NaN)
const sPropInf: string = formatProperty(Infinity)
const sProp3: string = formatProperty(Symbol('x'))
const sTrim: string = trimSlash('a/')
const sSan: string = sanitize('a/')

// @ts-expect-error type-level camelize<'x_y'> keeps underscore unchanged (does NOT match runtime 'xY')
assertType<Equal<camelize<'x_y'>, 'xY'>>()

// @ts-expect-error type-level hyphenate<'AB'> produces leading '-a-b' (does NOT match runtime 'ab')
assertType<Equal<hyphenate<'AB'>, 'ab'>>()

// @ts-expect-error formatProperty only accepts string | number | symbol (keyof any)
const badProp: string = formatProperty({})

// @ts-expect-error formatProperty rejects null
const badPropNull: string = formatProperty(null)

// @ts-expect-error formatProperty rejects undefined
const badPropUndef: string = formatProperty(undefined)

// @ts-expect-error capitalize expects a string
const badCap: string = capitalize(123)

export {
  sCap,
  sUncap,
  sCamel,
  sParam,
  sSnake,
  sCamelize,
  sHyphenate,
  sProp1,
  sProp2,
  sPropNumF64,
  sPropNegZero,
  sPropNaN,
  sPropInf,
  sProp3,
  sTrim,
  sSan,
  badProp,
  badPropNull,
  badPropUndef,
  badCap,
}
