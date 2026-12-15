declare global {
  interface Buffer extends Uint8Array {
    toString(encoding?: string): string
  }
  var Buffer: {
    from(input: ArrayBuffer | SharedArrayBuffer | ArrayBufferView | string, encoding?: string): Buffer
  }
}

import Schema from '@deepseek-ai/schemastery'

const _resolveCheck: Schemastery.Resolve = (data, schema, options, strict) => {
  void schema
  void options
  void strict
  return [data]
}

const sAny: Schema<number, number, 'plain'> = Schema.any<number>()
const sCustom: Schema<string> = Schema({ type: 'any' })
const sExt: void = Schema.extend('typed_custom', _resolveCheck)
void sExt

const vAny: any = sAny(42, {
  autofix: false,
  path: ['a', 0],
  ignore: (_d, _s) => false,
})
void vAny

const resolvedPair: [any, any?] = Schema.resolve(1, sCustom, { path: [] }, true)
void resolvedPair

const stdRes = sCustom['~standard'].validate('ok')
if ('issues' in stdRes && stdRes.issues) {
  const firstMsg: string = stdRes.issues[0]!.message
  void firstMsg
}

const err = new Schema.ValidationError('bad', { path: ['p', 1] })
const isErr: boolean = Schema.ValidationError.is(err)
const metaCheck: Schemastery.Meta<string> = {
  required: true,
  loose: false,
  default: 'x',
  description: { en: 'desc' },
}
void isErr
void metaCheck

type CheckFromStr = Schemastery.From<typeof String>
type CheckFromLit = Schemastery.From<'abc'>
type CheckTypeS = Schemastery.TypeS<typeof Number>
type CheckTypeT = Schemastery.TypeT<typeof Number>
const f1: CheckTypeS = 1
const f2: CheckTypeT = 2
const fs1: CheckFromStr = Schema.any() as unknown as CheckFromStr
const fl1: CheckFromLit = Schema.any() as unknown as CheckFromLit
void f1
void f2
void fs1
void fl1
