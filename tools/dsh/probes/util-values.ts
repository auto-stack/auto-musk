import assert from 'node:assert/strict'
import {
  assertNever,
  deepEqualJson,
  deepFreeze,
  isJsonValue,
  PartialArguments,
  snapshotJsonValue,
  WeakMapWithValues,
  type JsonValue,
} from '@deepseek-ai/dsh-util-values'

const rawStdoutLog = console.log.bind(console)

function trace(c: string, step: number, op: string, payload: Record<string, unknown>): void {
  rawStdoutLog(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string): void {
  rawStdoutLog(`CASE_PASS|${c}`)
}

function runCase1(): void {
  const c = 'case_1_v01_json_snapshot_validate_equal_and_freeze'

  const leaf = { x: 1 }
  const dag = { a: leaf, b: leaf }
  const snapDag = snapshotJsonValue(dag) as Record<string, Record<string, number>>
  assert.ok(snapDag)
  const dagDetached = snapDag.a !== snapDag.b && snapDag.a !== leaf && deepEqualJson(snapDag, dag)

  const cyc: Record<string, unknown> = {}
  cyc.self = cyc
  const sparse = [1, 2]
  delete sparse[0]
  const extraArr = ['a'] as unknown[] & { extra?: number }
  extraArr.extra = 9
  const nonEnum: Record<string, unknown> = {}
  Object.defineProperty(nonEnum, 'hidden', { value: 1, enumerable: false })

  const protoInput = Object.defineProperty({}, '__proto__', {
    value: { admin: true },
    enumerable: true,
    configurable: true,
    writable: true,
  }) as Record<string, unknown>
  const snapProto = snapshotJsonValue(protoInput) as Record<string, unknown>
  const protoOwn = Object.hasOwn(snapProto, '__proto__') && (snapProto['__proto__'] as Record<string, unknown>).admin === true

  let assertMsg = ''
  try {
    assertNever('bad-tag' as never, 'TestCtx')
  } catch (e) {
    assertMsg = (e as Error).message
  }

  trace(c, 1, 'json_validate_snapshot_and_assert_never', {
    valid_null_prim: isJsonValue(null) && isJsonValue(true) && isJsonValue(12) && isJsonValue('hi'),
    reject_neg_zero: !isJsonValue(-0) && snapshotJsonValue(-0) === undefined,
    reject_nan_inf: !isJsonValue(Number.NaN) && !isJsonValue(Number.POSITIVE_INFINITY) && !isJsonValue(Number.NEGATIVE_INFINITY),
    reject_date_fn: !isJsonValue(new Date(0)) && !isJsonValue(() => 1) && !isJsonValue(undefined),
    reject_cycle: !isJsonValue(cyc) && snapshotJsonValue(cyc) === undefined,
    reject_sparse_extra: !isJsonValue(sparse) && !isJsonValue(extraArr) && !isJsonValue(nonEnum),
    dag_detached: dagDetached,
    proto_own_preserved: protoOwn,
    assert_never_msg: assertMsg,
  })

  const eqPermute = deepEqualJson({ a: 1, b: [true, { c: -0, d: 'x' }] }, { b: [true, { d: 'x', c: 0 }], a: 1 })
  const eqMismatch = deepEqualJson({ a: 1 }, { a: 1, b: 2 })
  const sigCtrl = new AbortController()
  const graph = { nested: { items: [1, 2] }, sig: sigCtrl.signal, meta: { ok: true } }
  const frozen = deepFreeze(graph)

  trace(c, 2, 'deep_equal_and_deep_freeze', {
    eq_permute_neg_zero: eqPermute,
    eq_mismatch: eqMismatch,
    frozen_root_nested: Object.isFrozen(frozen) && Object.isFrozen(frozen.nested) && Object.isFrozen(frozen.nested.items),
    abort_signal_mutable: !Object.isFrozen(frozen.sig),
  })

  casePass(c)
}

function runCase2(): void {
  const c = 'case_2_v02_weak_map_with_values_lifecycle'

  const k1 = {}
  const k2 = {}
  const v1 = { name: 'first' }
  const v2 = { name: 'second' }
  const v3 = { name: 'replacement' }
  const wm = new WeakMapWithValues<object, { name: string }>()

  const beforeEmpty = wm.get(k1) === undefined && !wm.has(k1)
  const fluent = wm.set(k1, v1) === wm
  wm.set(k2, v2)
  wm.set(k1, v1)
  const orderAfterIdentical = [...wm.values].map(v => v.name)
  wm.set(k1, v3)
  const orderAfterReplace = [...wm.values].map(v => v.name)

  trace(c, 1, 'weak_map_lookup_insert_and_dedup', {
    before_empty: beforeEmpty,
    fluent_set: fluent,
    has_k2: wm.has(k2) && wm.get(k1) === v3,
    order_after_identical: orderAfterIdentical,
    order_after_replace: orderAfterReplace,
  })

  const delMissing = wm.delete({})
  const delK1 = wm.delete(k1)
  const afterDel = [...wm.values].map(v => v.name)
  wm.clear()
  const afterClearLen = wm.values.size
  const clearedLookup = wm.get(k2) === undefined && !wm.has(k2)
  wm.set(k1, v1)
  const reuseOrder = [...wm.values].map(v => v.name)

  trace(c, 2, 'weak_map_delete_clear_and_reuse', {
    del_missing: delMissing,
    del_k1: delK1,
    after_del: afterDel,
    after_clear_len: afterClearLen,
    cleared_lookup: clearedLookup,
    reuse_order: reuseOrder,
  })

  casePass(c)
}

function streamFragments(frags: readonly string[], key: string): Record<string, unknown> {
  const pa = new PartialArguments()
  for (const f of frags) pa.append(f)
  return {
    text: pa.text(key) ?? null,
    later: pa.text('later') ?? null,
    closed: pa.closed(),
    complete: pa.complete(key),
    invalid: pa.invalid,
  }
}

function runCase3(): void {
  const c = 'case_3_v03_partial_arguments_streaming_strings_and_escapes'

  const r1 = streamFragments(['{"command":"a\\\\', '\\"b","later":"ok"}'], 'command')
  const r2 = streamFragments(['{"command":"a\\\\', '\\\\","later":"ok"}'], 'command')
  const r3 = streamFragments(['{"command":"a\\u00', '22b","later":"ok"}'], 'command')
  const r4 = streamFragments(['{"file_path":"a\\u', '4e2d"}'], 'file_path')

  const pu = PartialArguments.fromText('{"file_path":"😀bc","other":1}')
  const lenOpts = pu.stringLength('file_path', { step: 4, offset: 1 })
  const ex3 = pu.stringExceeds('file_path', 3)
  const ex4 = pu.stringExceeds('file_path', 4)
  const pfx4 = pu.textPrefix('file_path', 4)

  trace(c, 1, 'streaming_quotes_backslashes_and_escapes', {
    odd_slash: r1,
    even_slash: r2,
    unicode_quote: r3,
    unicode_cjk: r4,
    surrogate_len: lenOpts ?? null,
    exceeds_3_4: [ex3, ex4],
    prefix_4: pfx4 ?? null,
  })

  const pa = new PartialArguments()
  const refEmpty = pa.refresh()
  pa.append('{"content":"abc"')
  const refUnread = pa.refresh()
  const len1 = pa.stringLength('content', { step: 4 })
  pa.append(',"next":"z"}')
  const refClosed = pa.refresh()

  const stepTrack = new PartialArguments()
  stepTrack.append('{"c":"ab"')
  void stepTrack.stringLength('c', { step: 4 })
  const c1 = stepTrack.refresh()
  const st2 = new PartialArguments()
  st2.append('{"c":"ab')
  void st2.stringLength('c', { step: 4 })
  st2.append('c"')
  const cLenStep3 = st2.refresh()
  st2.append('}')
  const cCloseOnly = st2.refresh()

  const compTrack = new PartialArguments()
  compTrack.append('{"k":"ab')
  void compTrack.complete('k')
  compTrack.append('"')
  const compDone = compTrack.refresh()

  const invQ = PartialArguments.fromText(String.raw`{"file_path":"ab\q","later":"x"}`)
  const qPrefix = invQ.text('file_path')
  const qComplete = invQ.complete('file_path')
  const qInvalid = invQ.invalid

  const invCtrl = PartialArguments.fromText('{"file_path":"ab\nc","later":"x"}')
  const ctrlPrefix = invCtrl.text('file_path')
  const ctrlInvalid = invCtrl.invalid

  trace(c, 2, 'streaming_lazy_refresh_and_invalid_prefix', {
    ref_empty_unread_closed: [refEmpty, refUnread, refClosed],
    len1: len1 ?? null,
    step_refresh_stay_vs_close: [c1, cLenStep3, cCloseOnly, compDone],
    bad_escape: [qPrefix ?? null, qComplete, qInvalid],
    raw_ctrl: [ctrlPrefix ?? null, ctrlInvalid],
  })

  casePass(c)
}

function runCase4(): void {
  const c = 'case_4_v04_partial_arguments_values_objects_and_invalid_recovery'

  const empty = PartialArguments.EMPTY
  const fromObj = PartialArguments.fromObject({ path: 'x', count: 3, ok: false })
  const fromArr = PartialArguments.fromObject(['not', 'object'])

  let sealedThrew = false
  try {
    fromObj.append('x')
  } catch (e) {
    sealedThrew = (e as Error).message === 'PartialArguments: cannot append to a sealed view'
  }

  const sv = new PartialArguments()
  sv.append('{"nested":{"a":[1,true,"}x"]')
  const nestedBefore = sv.value('nested')
  const nestedCompleteBefore = sv.complete('nested')
  sv.append('},"num":42}')
  const nestedAfter = sv.value('nested') as JsonValue
  const numAfter = sv.value('num')

  trace(c, 1, 'nested_values_empty_and_from_object', {
    empty_state: [empty.isSealed, empty.closed(), empty.keys(), empty.invalid],
    obj_text_path: fromObj.text('path') ?? null,
    obj_text_count: fromObj.text('count') ?? null,
    obj_val_count: fromObj.value('count') ?? null,
    obj_val_path: fromObj.value('path') ?? null,
    obj_keys: [...fromObj.keys()],
    arr_keys: [...fromArr.keys()],
    sealed_threw: sealedThrew,
    nested_before_null: nestedBefore === undefined && !nestedCompleteBefore,
    nested_after: nestedAfter,
    num_after: numAfter ?? null,
  })

  const s1 = new PartialArguments()
  s1.append('{"a":')
  s1.append('"x"}')
  const firstRef = s1.text('a')
  const sameView = s1.settle('{"a":"x"}') === s1
  const s1RefAfter = s1.refresh()
  const s1SameText = s1.text('a')

  const s2 = new PartialArguments()
  s2.append('{"a":"x"}')
  const rebuilt = s2.settle('{"a":"y"}')
  const diffView = rebuilt !== s2

  const badOuter = ['x', '{1', '{"a":1,}'].map(txt => {
    const p = PartialArguments.fromText(txt)
    return [p.closed(), p.invalid]
  })

  const openBadVal = new PartialArguments()
  openBadVal.append('{"bad":[tru],')
  const badValRead = openBadVal.value('bad')
  const openClosed = openBadVal.closed()
  const openInvalid = openBadVal.invalid

  trace(c, 2, 'settle_identity_and_invalid_json_recovery', {
    first_ref: firstRef ?? null,
    same_view: sameView,
    ref_after_settle: s1RefAfter,
    s1_text_after: s1SameText ?? null,
    diff_view_text: [diffView, rebuilt.text('a') ?? null],
    bad_outer: badOuter,
    open_bad_val: [badValRead === undefined, openClosed, openInvalid],
  })

  casePass(c)
}

function main(): void {
  runCase1()
  runCase2()
  runCase3()
  runCase4()
  rawStdoutLog('ALL_SPEC_PASS|4')
}

main()
