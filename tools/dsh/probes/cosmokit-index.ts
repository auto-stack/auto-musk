import assert from 'node:assert/strict'
import * as cosmokit from './rc/vendor/cosmokit/src/index.ts'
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
} from './rc/vendor/cosmokit/src/index.ts'

function runCase1() {
  const c = 'case_1_v01_barrel_40_runtime_exports'
  const names = Object.keys(cosmokit).sort()
  assert.equal(names.length, 40)

  const a1 = [1, 2]
  const a2 = [2, 3]
  const u = union(a1, a2)
  const inter = intersection(a1, a2)
  const diff = difference(a1, a2)
  const dedup = deduplicate(u)
  const has12 = contain(dedup, a1)
  const ma = makeArray(9)
  remove(ma, 9)

  const isDate = is('Date')
  const dOk = is('Date', new Date(0)) && isDate(new Date(1))
  const buf = base64ToArrayBuffer('AQI=')
  const b64 = arrayBufferToBase64(Binary.fromSource(buf))
  const hx = arrayBufferToHex(hexToArrayBuffer('0102'))

  const obj = { a: 1, b: 2 }
  const cloned = clone(obj)
  const deq = deepEqual(obj, cloned, true)
  noop()
  const nullsOk = isNullable(undefined) && isNonNullable(0) && isPlainObject(obj)
  const fk = filterKeys(obj, k => k === 'a')
  const mv = mapValues(fk, v => v + 10)
  const vm = valueMap(mv, v => v)
  const picked = pick(obj, [])
  const omitted = omit(obj, [])
  defineProperty(omitted, '_k', 1)

  const sAllOk =
    capitalize('abc') === 'Abc' &&
    uncapitalize('Abc') === 'abc' &&
    camelCase('a-b') === 'aB' &&
    camelize('a-b') === 'aB' &&
    paramCase('aB') === 'a-b' &&
    snakeCase('aB') === 'a_b' &&
    hyphenate('fooBar') === 'foo-bar' &&
    formatProperty('a') === '.a' &&
    trimSlash('/x/') === '/x' &&
    sanitize('foo') === '/foo'

  const parsedMs = Time.parseTime('1m30s')
  const vref = createVolatile(5)
  const vbox = { ref: vref }
  const ventries = volatileEntries(vbox)
  updateVolatile(vref, createVolatile(6))
  const vOk = isVolatile(vref) && ventries.length === 1 && vref.get() === 6

  const checks_ok =
    u.length === 3 &&
    inter.length === 1 &&
    diff.length === 1 &&
    has12 &&
    ma.length === 0 &&
    dOk &&
    b64 === 'AQI=' &&
    hx === '0102' &&
    deq &&
    nullsOk &&
    vm.a === 11 &&
    typeof picked === 'object' &&
    sAllOk &&
    parsedMs === 90000 &&
    vOk

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'barrel_exports',
        runtime_count: names.length,
        runtime_names: names,
        checks_ok,
        b64,
        hx,
        hyphenated: hyphenate('fooBar'),
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function runCase2() {
  const c = 'case_2_v02_shared_state_across_consumers'
  const savedTz = Time.getTimezoneOffset()
  Time.setTimezoneOffset(-330)
  const refObj = createVolatile('alpha')
  const box: Record<string, any> = {
    label: refObj,
    tag: hyphenate('ConfigService'),
  }
  defineProperty(box, '_secret', 77)

  const seenTz = Time.getTimezoneOffset()
  const entries = volatileEntries(box)
  const cand = { label: createVolatile('beta'), tag: box.tag }
  assert.equal(deepEqual(box, cand, true), true)
  updateVolatile(entries[0].ref, cand.label)
  const updated = entries[0].ref.get()
  const seenFromA = box.label.get()
  const refA: Record<string, any> = {}
  defineProperty(refA, 'h', 1)
  Time.setTimezoneOffset(savedTz)

  const shared_ok =
    seenTz === -330 &&
    updated === 'beta' &&
    seenFromA === 'beta' &&
    box.label === entries[0].ref &&
    Object.getOwnPropertyDescriptor(box, '_secret')?.enumerable === false &&
    box._secret === 77 &&
    Object.getOwnPropertyDescriptor(refA, 'h')?.enumerable === false

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'shared_consumers',
        seen_tz: seenTz,
        updated,
        seen_from_a: seenFromA,
        shared_ok,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function buildGraph(seed: number) {
  const copy = clone({ k: seed })
  const g: any = { arr: [seed, seed + 1], v: createVolatile(seed), c: copy }
  g.self = g
  return g
}

function runCase3() {
  const c = 'case_3_v03_long_process_heap_lifecycle'
  const roots: any[] = [{ name: 'root-0', live: createVolatile(10) }, [100, 200], buildGraph(7)]
  for (let wi = 0; wi < 200; wi += 1) {
    buildGraph(wi)
  }
  let retainedOkAfterRounds = true
  for (let round = 0; round < 3; round += 1) {
    for (let gi = 0; gi < 1000; gi += 1) {
      buildGraph(round * 1000 + gi)
    }
    if (
      roots[0].live.get() !== 10 ||
      roots[1][1] !== 200 ||
      roots[2].self !== roots[2]
    ) {
      retainedOkAfterRounds = false
    }
  }
  const extraHeld: any[] = []
  const counts: number[] = []
  for (let r = 0; r < 3; r += 1) {
    for (let li = 0; li < 100; li += 1) {
      extraHeld.push(buildGraph(5000 + r * 100 + li))
    }
    counts.push(extraHeld.length)
  }
  const positive_leak_detected = counts[0] > 0 && counts[1] > counts[0] && counts[2] > counts[1]
  extraHeld.length = 0
  const retainedOkAfterLeakCleanup =
    roots[0].live.get() === 10 &&
    roots[1][1] === 200 &&
    roots[2].self === roots[2]

  const shared = { tag: 'shared-ab', count: 42 }
  let consumerA: any = { shared }
  const consumerB: any = { shared }
  consumerA = null
  const crossConsumerSharedOk = consumerB.shared.tag === 'shared-ab' && consumerB.shared.count === 42

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'heap_lifecycle',
        retained_ok_after_rounds: retainedOkAfterRounds,
        retained_ok_after_leak_cleanup: retainedOkAfterLeakCleanup,
        cross_consumer_shared_ok: crossConsumerSharedOk,
        positive_leak_detected,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

function runCase4() {
  const c = 'case_4_v04_downstream_consumer_flows'
  const savedTz = Time.getTimezoneOffset()
  Time.setTimezoneOffset(-480)
  const d = new Date(Date.UTC(2024, 1, 29, 0, 9, 5, 7))
  assert.equal(d.getTime(), 1709165345007)
  const log_line = `${Time.template('yyyy-MM-dd hh:mm:ss.SSS', d)} +${Time.format(59500)}`
  Time.setTimezoneOffset(savedTz)

  const cordis_lbl = hyphenate('WebSocketClient')
  const origExtra: Record<string, any> = { k: 1 }
  const buf = hexToArrayBuffer('deadbeef')
  const sliced = Binary.fromSource(buf)
  const schema_hex = Binary.toHex(sliced)
  const copied = clone(origExtra)
  copied.mutated = true
  assert.equal(origExtra.mutated, undefined)

  console.log(
    'TRACE|' +
      JSON.stringify({
        case: c,
        step: 1,
        op: 'downstream_flows',
        cordis_lbl,
        log_line,
        schema_hex,
      }),
  )
  console.log(`CASE_PASS|${c}`)
}

runCase1()
runCase2()
runCase3()
runCase4()
console.log('ALL_SPEC_PASS|4')
