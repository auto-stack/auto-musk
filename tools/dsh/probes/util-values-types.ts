import {
  assertNever,
  deepEqualJson,
  deepFreeze,
  isJsonValue,
  PartialArguments,
  snapshotJsonValue,
  WeakMapWithValues,
  type JsonValue,
  type LengthReadOptions,
} from '@deepseek-ai/dsh-util-values'

const j1: JsonValue = { ok: true, arr: [1, 'x', null] }
const eq: boolean = deepEqualJson(j1, j1)
const ok: boolean = isJsonValue(j1)
const snap: JsonValue | undefined = snapshotJsonValue(j1)
const frz: JsonValue = deepFreeze(j1)

const wm = new WeakMapWithValues<object, string>()
const wmRet: WeakMapWithValues<object, string> = wm.set({}, 'v')
const wmHas: boolean = wmRet.has({})
const wmGet: string | undefined = wmRet.get({})
const wmVals: ReadonlySet<string> = wmRet.values

const opts: LengthReadOptions = { step: 4, offset: 1 }
const paEmpty: PartialArguments = PartialArguments.EMPTY
const paTxt: PartialArguments = PartialArguments.fromText('{"k":"v"}')
const paObj: PartialArguments = PartialArguments.fromObject({ k: 'v' })
const pLen: number | undefined = paTxt.stringLength('k', opts)
const pEx: boolean = paTxt.stringExceeds('k', 2)
const pTxt: string | undefined = paTxt.text('k')
const pPfx: string | undefined = paTxt.textPrefix('k', 1)
const pVal: JsonValue | undefined = paObj.value('k')

function checkExhaustive(x: 'a' | 'b'): number {
  switch (x) {
    case 'a': return 1
    case 'b': return 2
    default: return assertNever(x, 'checkExhaustive')
  }
}

// @ts-expect-error LengthReadOptions expects numeric step, not string
const badOpts: LengthReadOptions = { step: '4' }
// @ts-expect-error PartialArguments.stringExceeds expects numeric maxLength
const badEx: boolean = paTxt.stringExceeds('k', '2')

void [eq, ok, snap, frz, wmHas, wmGet, wmVals, paEmpty, pLen, pEx, pTxt, pPfx, pVal, checkExhaustive('a'), badOpts, badEx]
