import assert from 'node:assert/strict'
import { clone, deepEqual, is } from './rc/vendor/cosmokit/src/types.ts'
import { createVolatile, updateVolatile, volatileEntries } from './rc/vendor/cosmokit/src/volatile.ts'

function bytesOf(source: ArrayBuffer | SharedArrayBuffer): number[] {
  return Array.from(new Uint8Array(source))
}

function runCase1() {
  const c = 'case_1_v01_clone_graph_descriptors_and_specials'
  let getterCalls = 0
  const proto = { inherited: 7 }
  const shared = { v: 42 }
  const sym = Symbol('tag')
  const root: any = Object.create(proto)
  root.a = shared
  root.b = shared
  root.self = root
  Object.defineProperty(root, 'hidden', { value: 'secret', enumerable: false, writable: true, configurable: true })
  root[sym] = 99
  Object.defineProperty(root, 'computed', {
    enumerable: true,
    configurable: true,
    get() {
      getterCalls += 1
      return 123
    },
  })

  const cloned = clone(root)
  cloned.a.v = 100

  const d = new Date(12345)
  const dCloned = clone({ x: d, y: d })

  const reOrig = /abc/ig
  const reCloned = clone(reOrig)

  const ab = new Uint8Array([10, 20, 30, 40]).buffer
  const abCloned = clone(ab)
  const sab = new SharedArrayBuffer(2)
  new Uint8Array(sab).set([50, 60])
  const sabCloned = clone(sab)
  const sub = new Uint8Array(ab, 1, 2)
  const subCloned = clone(sub) as unknown as ArrayBuffer

  // eslint-disable-next-line no-sparse-arrays
  const sparse = [, 1, , ]
  const sparseCloned = clone(sparse)
  sparseCloned[1] = 999

  const hiddenDesc = Object.getOwnPropertyDescriptor(cloned, 'hidden')
  const computedDesc = Object.getOwnPropertyDescriptor(cloned, 'computed')

  const flags: boolean[] = [
    cloned !== root,
    cloned.self === cloned,
    cloned.a !== shared,
    cloned.a === cloned.b,
    shared.v === 42,
    cloned.b.v === 100,
    cloned.hidden === 'secret',
    hiddenDesc?.enumerable === false,
    cloned[sym] === 99,
    typeof computedDesc?.get === 'function',
    cloned.inherited === 7,
    getterCalls === 0,
    dCloned.x !== d,
    dCloned.x !== dCloned.y,
    dCloned.x.getTime() === 12345,
    reCloned !== reOrig && reCloned.source === 'abc' && reCloned.flags === 'gi',
    abCloned !== ab && is('ArrayBuffer', abCloned),
    sabCloned !== sab && is('SharedArrayBuffer', sabCloned),
    is('ArrayBuffer', subCloned),
    sparseCloned.length === 2 && !(0 in sparseCloned) && sparse[1] === 1,
  ]

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'clone_graph',
        flags,
        sub_cloned_bytes: bytesOf(subCloned),
      }),
  )

  const getterDescOrig = Object.getOwnPropertyDescriptor(root, 'computed')
  const setterTarget: any = { _base: 23 }
  let getterFnCalls = 0
  let setterFnCalls = 0
  let lastGetterThis: any = null
  let lastSetterThis: any = null
  function computedGet(this: any) {
    getterFnCalls += 1
    lastGetterThis = this
    return this._base + 100
  }
  function computedSet(this: any, val: number) {
    setterFnCalls += 1
    lastSetterThis = this
    this._base = val
  }
  Object.defineProperty(setterTarget, 'computed', {
    enumerable: true,
    configurable: true,
    get: computedGet,
    set: computedSet,
  })
  const symHidden = Symbol('sym_acc')
  let symGetterCalls = 0
  let lastSymThis: any = null
  setterTarget._symVal = 777
  Object.defineProperty(setterTarget, symHidden, {
    enumerable: false,
    configurable: true,
    get(this: any) {
      symGetterCalls += 1
      lastSymThis = this
      return this._symVal
    },
  })
  let boomCalls = 0
  const boomObj: any = {}
  Object.defineProperty(boomObj, 'boom', {
    enumerable: true,
    configurable: true,
    get() {
      boomCalls += 1
      throw new Error('getter exploded')
    },
  })

  const clonedTarget = clone(setterTarget)
  const clonedBoom = clone(boomObj)
  const cloneCountZero = getterFnCalls === 0 && symGetterCalls === 0 && boomCalls === 0
  const cloneVal1 = clonedTarget.computed
  const cloneReadCalls1 = getterFnCalls
  const cloneReadThisIsClone = lastGetterThis === clonedTarget
  const origVal1 = setterTarget.computed
  const origReadCalls2 = getterFnCalls
  const origReadThisIsOrig = lastGetterThis === setterTarget
  clonedTarget.computed = 77
  const setterCalls1 = setterFnCalls
  const setterThisIsClone = lastSetterThis === clonedTarget
  const cloneAfterWrite = clonedTarget.computed
  const origAfterWrite = setterTarget.computed
  const clonedSymDesc = Object.getOwnPropertyDescriptor(clonedTarget, symHidden)
  const clonedTargetDesc = Object.getOwnPropertyDescriptor(clonedTarget, 'computed')
  const origTargetDesc = Object.getOwnPropertyDescriptor(setterTarget, 'computed')
  const clonedSymVal = clonedTarget[symHidden]
  const symCalls1 = symGetterCalls
  const symThisIsClone = lastSymThis === clonedTarget
  const clonedBoomDesc = Object.getOwnPropertyDescriptor(clonedBoom, 'boom')

  const accFlags: boolean[] = [
    cloneCountZero,
    cloneVal1 === 123,
    cloneReadCalls1 === 1,
    cloneReadThisIsClone,
    origVal1 === 123,
    origReadCalls2 === 2,
    origReadThisIsOrig,
    setterCalls1 === 1,
    setterThisIsClone,
    cloneAfterWrite === 177,
    origAfterWrite === 123,
    typeof getterDescOrig?.get === 'function',
    clonedTargetDesc?.get === origTargetDesc?.get && clonedTargetDesc?.set === origTargetDesc?.set,
    clonedSymDesc?.enumerable === false,
    clonedSymVal === 777,
    symCalls1 === 1,
    symThisIsClone,
    typeof clonedBoomDesc?.get === 'function' && boomCalls === 0,
  ]

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 2,
        op: 'clone_accessors_observable',
        flags: accFlags,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function runCase2() {
  const c = 'case_2_v02_sparse_arrays_nullable_and_undefined_keys'
  const hole1 = new Array(1)
  const undefArr = [undefined]
  const nullArr = [null]
  const newArr = ['new']
  const emptyArr: unknown[] = []

  const results: boolean[] = [
    deepEqual(hole1, undefArr, true),
    deepEqual(undefArr, hole1, true),
    deepEqual(hole1, undefArr, false),
    deepEqual(undefArr, hole1, false),
    deepEqual(hole1, nullArr, true),
    deepEqual(nullArr, hole1, true),
    deepEqual(undefArr, nullArr, true),
    deepEqual(undefArr, nullArr, false),
    deepEqual(hole1, newArr, true),
    deepEqual(newArr, hole1, true),
    deepEqual(hole1, emptyArr, true),
    deepEqual(emptyArr, hole1, true),
    deepEqual({}, { a: undefined }, true),
    deepEqual(NaN, NaN, true),
    deepEqual(-0, 0, true),
  ]

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'sparse_nullable',
        results,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function runCase3() {
  const c = 'case_3_v03_volatile_cycles_dag_and_specials'
  const v1 = createVolatile('a')
  const v2 = createVolatile('b')

  const cyc1: any = {}
  cyc1.self = cyc1
  const cyc2: any = {}
  cyc2.self = cyc2

  const leaf = { x: 1 }
  const dag1 = { p: leaf, q: leaf }
  const dag2 = { p: { x: 1 }, q: { x: 1 } }

  const u1 = new URL('https://EXAMPLE.com:443/')
  const u2 = new URL('https://example.com')
  const ua = new URL('https://a.example')
  const ub = new URL('https://b.example')

  const p = { k: 1 }
  const cp1 = Object.assign(Object.create(p), { z: 2 })
  const cp2 = Object.assign(Object.create(p), { z: 2 })

  const results: boolean[] = [
    deepEqual(v1, v2, true),
    deepEqual(v1, 'a', true),
    deepEqual('a', v1, true),
    deepEqual(cyc1, cyc1, true),
    deepEqual(cyc1, cyc2, true),
    deepEqual(dag1, dag2, true),
    deepEqual(u1, u2, true),
    deepEqual(ua, ub, true),
    deepEqual(u2, {}, true),
    deepEqual({}, u2, true),
    deepEqual(/a/g, /a/i, true),
    deepEqual(/a/gi, /a/ig, true),
    deepEqual(new Date(0), new Date(0), true),
    deepEqual(new Uint8Array([1, 2]).buffer, new Uint8Array([1, 3]).buffer, true),
    deepEqual(cp1, cp2, true),
    deepEqual(cp1, cp2, false),
  ]

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'volatile_cycles_dag',
        results,
      }),
  )

  const urlPairs: Array<[string, string]> = [
    ['https://[0:0:0:0:0:0:0:1]/', 'https://[::1]/'],
    ['https://[2001:0DB8:0000:0000:0000:0000:0000:0001]/', 'https://[2001:db8::1]/'],
    ['https://[2001:db8:0:0:1:0:0:1]/', 'https://[2001:db8::1:0:0:1]/'],
    ['https://[2001:db8:0:1:1:1:1:1]/', 'https://[2001:db8:0:1:1:1:1:1]/'],
    ['https://[::ffff:192.0.2.128]/', 'https://[::ffff:c000:280]/'],
    ['https://bücher.example/a/../b', 'https://xn--bcher-kva.example/b'],
    ['https://BÜCHER.example/', 'https://xn--bcher-kva.example/'],
    ['https://测试.example/p', 'https://xn--0zwm56d.example/p'],
    ['http://example.com:80/a/./b/../c', 'http://EXAMPLE.COM/a/c'],
    ['ws://example.com:80/s', 'ws://example.com/s'],
    ['wss://example.com:443/s', 'wss://example.com/s'],
    ['ftp://example.com:21/f', 'ftp://example.com/f'],
    ['https://example.com/a//b/', 'https://example.com/a/b/'],
    ['https://example.com:443/p', 'https://example.com:8443/p'],
    ['https://example.com/a', 'https://example.com/b'],
    ['http://example.com/', 'https://example.com/'],
  ]
  const urlEq = urlPairs.map(([a, b]) => deepEqual(new URL(a), new URL(b), true))
  const urlHrefs = urlPairs.map(([a]) => new URL(a).href)

  const n1: any = { name: 'n1' }
  const n2: any = { name: 'n2' }
  n1.next = n2
  n2.next = n1
  const m1: any = { name: 'n1' }
  const m2: any = { name: 'n2' }
  m1.next = m2
  m2.next = m1

  const isoGraphResults: boolean[] = [
    deepEqual(n1, n1, true),
    deepEqual(n1, m1, true),
  ]

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 2,
        op: 'url_canonicalization_and_graphs',
        url_eq: urlEq,
        url_hrefs: urlHrefs,
        iso_graph_results: isoGraphResults,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function loaderTryVolatileUpdate(effective: any, candidate: any): string {
  if (!deepEqual(effective, candidate, true)) {
    return 'full-reload'
  }
  const refs = volatileEntries(effective)
  if (!refs.length) return 'noop'
  const changed: string[] = []
  for (const { path, ref } of refs) {
    const src = path.reduce<any>((acc, key) => Reflect.get(acc, key), candidate)
    if (!deepEqual(ref.get(), src.get(), true)) {
      updateVolatile(ref, src)
      changed.push(path.join('.'))
    }
  }
  if (!changed.length) return 'noop'
  return `volatile:${changed.join(',')}`
}

function runCase4() {
  const c = 'case_4_v04_loader_two_layer_and_schemastery_clone'
  const rTitle = createVolatile('v1')
  const eff = { fixed: 'same', title: rTitle }

  const candVol = { fixed: 'same', title: createVolatile('v2') }
  const updVol = loaderTryVolatileUpdate(eff, candVol)
  const titleAfter = rTitle.get()

  const updNoop = loaderTryVolatileUpdate(eff, candVol)

  const candOrd = { fixed: 'changed', title: createVolatile('v3') }
  const updOrd = loaderTryVolatileUpdate(eff, candOrd)

  const fb = { count: 1 }
  const outFb = clone(fb)
  outFb.count = 99
  const fbIsolated = fb.count === 1 && outFb.count === 99
  assert.equal(updVol, 'volatile:title')
  assert.equal(updNoop, 'noop')
  assert.equal(updOrd, 'full-reload')

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'loader_schemastery',
        upd_vol: updVol,
        title_after: titleAfter,
        upd_noop: updNoop,
        upd_ord: updOrd,
        fb_isolated: fbIsolated,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

runCase1()
runCase2()
runCase3()
runCase4()
console.log('ALL_SPEC_PASS|4')
