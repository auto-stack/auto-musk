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
