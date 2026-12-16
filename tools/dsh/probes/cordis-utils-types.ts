declare global {
  interface Buffer extends Uint8Array {
    toString(encoding?: string): string
  }
  var Buffer: {
    from(input: ArrayBuffer | SharedArrayBuffer | ArrayBufferView | string, encoding?: string): Buffer
  }
}

import {
  DisposableList,
  symbols,
  isConstructor,
  joinPrototype,
  isObject,
  getPropertyDescriptor,
  getTraceable,
  withProps,
  createCallable,
  composeError,
  buildOuterStack,
  type Tracker,
} from './rc/vendor/cordis/src/utils.ts'

const list = new DisposableList<{ id: number }>()
const obj = { id: 1 }
const dispose = list.push(obj)
const ok: boolean = list.delete(obj)
const cleared: { id: number }[] = list.clear()
const _disposeCheck: () => boolean = dispose

const tracker: Tracker = { associate: 'svc', property: 'ctx', noShadow: true }
const s1: symbol = symbols.shadow
const s2: symbol = symbols.resolveConfig
const ctorCheck: boolean = isConstructor(class {})
const objCheck: boolean = isObject({})
const desc = getPropertyDescriptor({}, 'a')
const joined = joinPrototype({}, Function.prototype)
const wp = withProps({ a: 1 }, { b: 2 })
const tr = getTraceable({} as any, {})
const cb = createCallable('svc', Function.prototype, tracker)
const getStack: () => string[] = buildOuterStack(1)
const comp: number = composeError(() => 42, getStack)

void [ok, cleared, _disposeCheck, s1, s2, ctorCheck, objCheck, desc, joined, wp, tr, cb, comp]
