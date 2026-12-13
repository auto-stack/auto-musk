import assert from 'node:assert/strict'
import {
  noop,
  isNullable,
  isNonNullable,
  isPlainObject,
  filterKeys,
  mapValues,
  valueMap,
  pick,
  omit,
  defineProperty,
} from './rc/vendor/cosmokit/src/misc.ts'
import { makeArray } from './rc/vendor/cosmokit/src/array.ts'

function makeTagger() {
  const seen: unknown[] = []
  return {
    tagOf(obj: unknown): string {
      for (let i = 0; i < seen.length; i += 1) {
        if (seen[i] === obj) return `obj#${i}`
      }
      const id = seen.length
      seen.push(obj)
      return `obj#${id}`
    },
  }
}

function labelOf(v: unknown): string {
  if (v === undefined) return 'undefined'
  if (v === null) return 'null'
  if (typeof v === 'boolean') return v ? 'bool:true' : 'bool:false'
  if (typeof v === 'number') return `int:${v}`
  if (typeof v === 'string') return `str:${v}`
  if (Array.isArray(v)) return 'array'
  if (v instanceof Date) return 'date'
  if (typeof v === 'function') return 'function'
  if (typeof v === 'symbol') return `Symbol(${v.description ?? ''})`
  if (typeof v === 'object') return 'object'
  return 'unknown'
}

function trace(payload: Record<string, unknown>) {
  console.log('TRACE|' + JSON.stringify(payload))
}

function runCase1() {
  const c = 'case_1_nullish_noop_and_is_plain_object'
  const n = noop()
  assert.equal(n, undefined)
  trace({ case: c, step: 1, op: 'noop', ret: labelOf(n) })

  const inputs: [string, unknown][] = [
    ['undefined', undefined],
    ['null', null],
    ['false', false],
    ['zero', 0],
    ['empty_str', ''],
    ['array', [1, 2]],
    ['empty_obj', {}],
    ['date', new Date(0)],
    ['func', () => 1],
  ]
  for (let i = 0; i < inputs.length; i += 1) {
    const [lbl, v] = inputs[i]!
    trace({
      case: c,
      step: i + 2,
      op: `probe_${lbl}`,
      nullable: isNullable(v),
      non_nullable: isNonNullable(v),
      plain_ret: labelOf(isPlainObject(v)),
    })
  }

  const ma0 = makeArray(undefined as unknown as number | number[] | undefined)
  const ma1 = makeArray(null as unknown as number | number[] | null)
  const ma2 = makeArray(false as unknown as boolean | boolean[])
  const ma3 = makeArray(0 as unknown as number | number[])
  const ma4 = makeArray('' as unknown as string | string[])
  const ma5 = makeArray([7, 8])
  trace({
    case: c,
    step: 11,
    op: 'make_array_consumer',
    lens: [ma0.length, ma1.length, ma2.length, ma3.length, ma4.length, ma5.length],
    items: [labelOf(ma2[0]), labelOf(ma3[0]), labelOf(ma4[0]), labelOf(ma5[0]), labelOf(ma5[1])],
  })
  console.log(`CASE_PASS|${c}`)
}

function runCase2() {
  const c = 'case_2_filter_keys_order_and_abort'
  const proto = { inherited: 999 }
  const obj: Record<string, unknown> = Object.create(proto)
  obj['b'] = 1
  obj['10'] = 2
  obj['2'] = 3
  obj['a'] = 4
  const sym = Symbol('sym_k')
  ;(obj as Record<symbol, unknown>)[sym] = 55
  Object.defineProperty(obj, 'hidden', { value: 77, writable: true, enumerable: false, configurable: true })

  const calls: string[] = []
  const out = filterKeys(obj as Record<string, number>, (key, value) => {
    calls.push(`${key}:${value}`)
    return key !== '10'
  })
  trace({
    case: c,
    step: 1,
    op: 'filter_keys',
    callbacks: calls,
    out_keys: Object.keys(out),
    out_vals: Object.keys(out).map((k) => `${k}=${(out as Record<string, unknown>)[k]}`),
    has_hidden: Object.prototype.hasOwnProperty.call(out, 'hidden'),
    has_sym: sym in out,
    has_inherited: 'inherited' in out,
  })

  const abortCalls: string[] = []
  let aborted = false
  try {
    filterKeys(obj as Record<string, number>, (key, value) => {
      abortCalls.push(`${key}:${value}`)
      if (key === '10') throw new Error('stop-filter')
      return true
    })
  } catch {
    aborted = true
  }
  assert.equal(aborted, true)
  trace({
    case: c,
    step: 2,
    op: 'filter_keys_abort',
    aborted,
    callbacks: abortCalls,
  })
  console.log(`CASE_PASS|${c}`)
}

function runCase3() {
  const c = 'case_3_map_values_and_value_map_alias'
  assert.equal(valueMap, mapValues)
  const proto = { inherited: 999 }
  const obj: Record<string, number> = Object.create(proto)
  obj['b'] = 100
  obj['10'] = 200
  obj['2'] = 300
  obj['a'] = 400
  const sym = Symbol('sym_m')
  ;(obj as Record<symbol, unknown>)[sym] = 55
  Object.defineProperty(obj, 'hidden', { value: 77, writable: true, enumerable: false, configurable: true })

  const calls1: string[] = []
  const m1 = mapValues(obj, (value, key) => {
    calls1.push(`${key}<-${value}`)
    return `${key}=${value}`
  })
  const calls2: string[] = []
  const m2 = valueMap(obj, (value, key) => {
    calls2.push(`${key}<-${value}`)
    return `${key}=${value}`
  })
  trace({
    case: c,
    step: 1,
    op: 'map_values_and_alias',
    alias_same: valueMap === mapValues,
    callbacks1: calls1,
    callbacks2: calls2,
    out_keys: Object.keys(m1),
    out_vals1: Object.keys(m1).map((k) => m1[k]),
    out_vals2: Object.keys(m2).map((k) => m2[k]),
  })

  const abortCalls: string[] = []
  let aborted = false
  try {
    valueMap(obj, (value, key) => {
      abortCalls.push(`${key}<-${value}`)
      if (key === '10') throw new Error('stop-map')
      return value
    })
  } catch {
    aborted = true
  }
  assert.equal(aborted, true)
  trace({
    case: c,
    step: 2,
    op: 'value_map_abort',
    aborted,
    callbacks: abortCalls,
  })
  console.log(`CASE_PASS|${c}`)
}

function runCase4() {
  const c = 'case_4_pick_and_omit_shallow_copy_and_forced'
  const tagger = makeTagger()
  const nested = { inner: 42 }
  const src: { a: number; u: number | undefined; nested: { inner: number }; missing?: number } = {
    a: 1,
    u: undefined,
    nested,
  }
  const nestedTag = tagger.tagOf(nested)
  const srcTag = tagger.tagOf(src)

  const pNoKeys = pick(src)
  trace({
    case: c,
    step: 1,
    op: 'pick_no_keys',
    same_src: tagger.tagOf(pNoKeys) === srcTag,
    nested_tag: tagger.tagOf(pNoKeys.nested),
    nested_same: tagger.tagOf(pNoKeys.nested) === nestedTag,
    keys: Object.keys(pNoKeys),
    has_u: 'u' in pNoKeys,
    u_val: labelOf(pNoKeys.u),
  })

  const pEmpty = pick(src, [])
  trace({
    case: c,
    step: 2,
    op: 'pick_empty_keys',
    keys: Object.keys(pEmpty),
  })

  const pDup = pick(src, ['a', 'a', 'u', 'missing', 'nested'])
  trace({
    case: c,
    step: 3,
    op: 'pick_dup_unforced',
    keys: Object.keys(pDup),
    a: pDup.a,
    has_u: 'u' in pDup,
    has_missing: 'missing' in pDup,
    nested_same: tagger.tagOf(pDup.nested) === nestedTag,
  })

  const pForced = pick(src, ['a', 'u', 'missing'], true)
  trace({
    case: c,
    step: 4,
    op: 'pick_forced',
    keys: Object.keys(pForced),
    a: pForced.a,
    has_u: 'u' in pForced,
    u_val: labelOf(pForced.u),
    has_missing: 'missing' in pForced,
    missing_val: labelOf(pForced.missing),
  })

  const oNoKeys = omit(src)
  const oDrop = omit(src, ['u', 'missing', 'u'])
  trace({
    case: c,
    step: 5,
    op: 'omit_cases',
    no_keys_same_src: tagger.tagOf(oNoKeys) === srcTag,
    no_keys_list: Object.keys(oNoKeys),
    no_keys_nested_same: tagger.tagOf(oNoKeys.nested) === nestedTag,
    drop_keys: Object.keys(oDrop),
    drop_has_u: 'u' in oDrop,
    src_keys_intact: Object.keys(src),
  })
  console.log(`CASE_PASS|${c}`)
}

function runCase5() {
  const c = 'case_5_define_property_hidden_symbol_and_redefine'
  const tagger = makeTagger()
  const target: Record<string | symbol, unknown> = { visible: 1 }
  const targetTag = tagger.tagOf(target)
  const sym = Symbol('tracker')

  const r1 = defineProperty(target, 'hidden', 10)
  const pickedEnum = pick(target)
  trace({
    case: c,
    step: 1,
    op: 'define_str',
    same_target: tagger.tagOf(r1) === targetTag,
    hidden_val: target['hidden'],
    enum_keys: Object.keys(target),
    picked_keys: Object.keys(pickedEnum),
    filtered_keys: Object.keys(filterKeys(target as Record<string, unknown>, () => true)),
  })

  target['hidden'] = 25
  const readAfterWrite = target['hidden']
  defineProperty(target, 'hidden', 30)
  trace({
    case: c,
    step: 2,
    op: 'write_and_redefine_str',
    after_write: readAfterWrite,
    after_redefine: target['hidden'],
    enum_keys: Object.keys(target),
  })

  const symVal = { count: 7 }
  const symValTag = tagger.tagOf(symVal)
  const r2 = defineProperty(target, sym, symVal)
  trace({
    case: c,
    step: 3,
    op: 'define_sym',
    same_target: tagger.tagOf(r2) === targetTag,
    sym_val_same: tagger.tagOf(target[sym]) === symValTag,
    sym_count: (target[sym] as { count: number }).count,
    enum_keys: Object.keys(target),
  })

  defineProperty(target, 'visible', 2)
  trace({
    case: c,
    step: 4,
    op: 'hide_existing_configurable',
    visible_val: target['visible'],
    enum_keys: Object.keys(target),
  })

  const locked: Record<string, unknown> = {}
  Object.defineProperty(locked, 'non_w', { value: 5, writable: false, enumerable: false, configurable: false })
  Object.defineProperty(locked, 'non_cfg_enum', { value: 6, writable: true, enumerable: true, configurable: false })
  let errNonW = false
  try {
    defineProperty(locked, 'non_w', 99)
  } catch {
    errNonW = true
  }
  let errNonCfgEnum = false
  try {
    defineProperty(locked, 'non_cfg_enum', 99)
  } catch {
    errNonCfgEnum = true
  }
  trace({
    case: c,
    step: 5,
    op: 'redefine_non_configurable_rejects',
    err_non_w: errNonW,
    err_non_cfg_enum: errNonCfgEnum,
  })
  console.log(`CASE_PASS|${c}`)
}

runCase1()
runCase2()
runCase3()
runCase4()
runCase5()
console.log('ALL_SPEC_PASS|5')
