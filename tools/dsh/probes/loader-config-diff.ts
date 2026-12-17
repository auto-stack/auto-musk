import z from '@deepseek-ai/schemastery'
import { equalExceptVolatile as equal } from './rc/vendor/loader/src/config/diff.ts'
import {
  evaluate,
  interpolate,
  isJsExpr,
} from './rc/vendor/loader/src/config/utils.ts'

function trace(c: string, step: number, op: string, payload: Record<string, unknown>) {
  console.log(`TRACE|${JSON.stringify({ case: c, step, op, ...payload })}`)
}

function casePass(c: string) {
  console.log(`CASE_PASS|${c}`)
}

function runCase1() {
  const c = 'case_1_v01_utils_is_js_expr_evaluate_and_interpolate'

  const plainExpr = { __jsExpr: 'a + 1' }
  const inheritedExpr = Object.create({ __jsExpr: 'x' })
  const nullProtoExpr = Object.assign(Object.create(null), { __jsExpr: 'x' })

  trace(c, 1, 'is_js_expr_and_evaluate', {
    plain_true: isJsExpr(plainExpr),
    inherited_true: isJsExpr(inheritedExpr),
    plain_array_false: isJsExpr([]),
    date_false: isJsExpr(new Date(0)),
    null_proto_false: isJsExpr(nullProtoExpr),
    prim_str_false: isJsExpr('__jsExpr'),
    null_false: isJsExpr(null),
    eval_add: evaluate({ a: 2, b: { c: 5 } }, 'a + b.c * 3'),
    eval_str_ternary: evaluate({ ok: true, tag: 'v3' }, "ok ? 'pfx:' + tag : 'off'"),
    eval_nullish: evaluate({ zero: 0, missing: null }, '(zero ?? 9) + (missing ?? 4)'),
    eval_typeof_eq: evaluate({ name: 'dsh' }, "typeof name === 'string' && name !== 'other'"),
    eval_neg_cmp: evaluate({ n: -3, limit: 0 }, '-n > limit && !(n >= 0)'),
    eval_short_and_null: evaluate({ user: null }, 'user && user.name'),
    eval_short_or_ok: evaluate({ cfg: 'ok' }, 'cfg || cfg.fallback'),
    eval_short_nullish_zero: evaluate({ zero: 0, alt: null }, 'zero ?? alt.bad'),
    eval_short_ternary: evaluate({ user: null }, "user ? user.name : 'anon'"),
    eval_empty_undef: evaluate({}, '   ') === undefined,
    eval_inf_and_coercion: evaluate({}, "(-1 / 0) === -Infinity && (1 == '1') && (+'5' * 2 === 10)"),
  })

  const ctx = { host: 'localhost', port: 8080, flags: ['a', 'b'], opt: null }
  const rawCfg = {
    url: { __jsExpr: "'http://' + host + ':' + (port + 1)" },
    nested: [{ flag: { __jsExpr: 'flags[1]' } }, 'lit'],
    fallback: { __jsExpr: "opt ?? 'default'" },
    raw_num: 42,
    flag: true,
  }
  const resolved = interpolate(ctx, rawCfg) as any

  trace(c, 2, 'interpolate_recursive', {
    url_out: resolved.url,
    flag_out: resolved.nested[0].flag,
    lit_out: resolved.nested[1],
    fallback_out: resolved.fallback,
    raw_num: resolved.raw_num,
    flag_bool: resolved.flag,
    prim_passthrough: interpolate(ctx, 'plain'),
  })

  casePass(c)
}

function runCase2() {
  const c = 'case_2_v02_volatile_frozen_nested_and_roundtrip'

  let validateCalls = 0
  const validate = (value: string) => {
    validateCalls += 1
    return value.trim()
  }
  const schema1 = z.object({
    title: z.transform(z.string(), validate).volatile(),
    fixed: z.string(),
  })
  Object.freeze(schema1.meta)
  Object.freeze(schema1.dict)
  const previous = Object.freeze({ title: 'old', fixed: 'same' })
  const next = Object.freeze({
    title: { __jsExpr: 'throw new Error("must not run")' },
    fixed: 'same',
  })

  const eqFirst = equal(previous, next, schema1)
  const eqSecond = equal(previous, next, schema1)

  trace(c, 1, 'vitest1_frozen_volatile_no_callback', {
    eq_first: eqFirst,
    eq_second: eqSecond,
    validate_calls: validateCalls,
    prev_title: previous.title,
    next_expr: (next.title as any).__jsExpr,
    meta_frozen: Object.isFrozen(schema1.meta),
    dict_frozen: Object.isFrozen(schema1.dict),
  })

  const schema2 = z.object({
    nested: z.object({ value: z.string().volatile() }),
    block: z.object({ title: z.string() }).volatile(),
    list: z.array(z.string()).volatile(),
    choice: z.union([z.string(), z.number()]).volatile(),
  })
  const next2 = {
    nested: { value: 'new' },
    block: { title: 'new' },
    list: ['new'],
    choice: 1,
  }
  const restored = new z<unknown>(JSON.parse(JSON.stringify(schema2)) as z<unknown>)

  const schema3 = z.object({
    nested: z
      .object({ live: z.string().volatile(), fixed: z.string() })
      .default({ fixed: 'default' }),
  })

  trace(c, 2, 'vitest2_3_nested_roundtrip_and_ordinary_diffs', {
    eq_empty_next: equal({}, next2, schema2),
    eq_next_empty: equal(next2, {}, schema2),
    eq_prim_volatile: equal('old', 'new', z.string().volatile()),
    eq_restored_roundtrip: equal({}, next2, restored),
    default_match: equal({}, { nested: { live: 'new', fixed: 'default' } }, schema3),
    missing_fixed: equal({}, { nested: { live: 'new' } }, schema3),
    unknown_field: equal({}, { unknown: 'new' }, schema3),
    parent_exprs_diff: equal(
      { nested: { __jsExpr: 'source.a' } },
      { nested: { __jsExpr: 'source.b' } },
      schema3,
    ),
    str_vs_obj: equal({ nested: 'invalid' }, { nested: { live: 'new' } }, schema3),
    dates_diff: equal({ nested: new Date(0) }, { nested: new Date(1) }, schema3),
    array_vs_nonempty: equal({ nested: [] }, { nested: ['new'] }, schema3),
  })

  casePass(c)
}

function runCase3() {
  const c = 'case_3_v03_non_schemastery_strict_raw_and_defaults'

  let normalizeCalls = 0
  const normalize = () => {
    normalizeCalls += 1
    return 'same'
  }
  const schema4 = z.object({
    fixed: z.transform(z.string(), normalize),
    live: z.string().volatile(),
  })
  let otherCalls = 0
  const other = {
    '~standard': {
      version: 1 as const,
      vendor: 'other',
      validate: () => {
        otherCalls += 1
        return { value: 'same' }
      },
    },
  }

  trace(c, 1, 'vitest4_5_non_schemastery_and_strict_raw', {
    transform_eq_false: equal({ fixed: 'first' }, { fixed: 'second' }, schema4),
    normalize_calls: normalizeCalls,
    other_vendor_false: equal('first', 'second', other),
    other_calls: otherCalls,
    undef_schema_prim_false: equal('first', 'second', undefined),
    arr_undef_vs_null: equal([undefined], [null], undefined),
    undef_vs_null: equal(undefined, null, undefined),
    obj_same_raw: equal({ fixed: 'same' }, { fixed: 'same' }, undefined),
    sparse_vs_dense_raw: equal({ list: Array(1) }, { list: ['new'] }, undefined),
  })

  const schema7 = z.object({
    nested: z.object({ fixed: z.string() }).default({ fixed: 'default' }),
  })
  const absentChecks: boolean[] = []
  for (const absent of [undefined, null]) {
    absentChecks.push(equal(absent, {}, schema7))
    absentChecks.push(equal({}, absent, schema7))
    absentChecks.push(equal({ nested: absent }, { nested: { fixed: 'default' } }, schema7))
  }

  const schema8 = z.object({ __jsExpr: z.string().volatile() })

  trace(c, 2, 'vitest7_8_absent_defaults_and_parent_js_expr', {
    absent_checks: absentChecks,
    nested_changed_false: equal({}, { nested: { fixed: 'changed' } }, schema7),
    nested_empty_false: equal({}, { nested: {} }, schema7),
    parent_js_expr_diff: equal({ __jsExpr: 'first' }, { __jsExpr: 'second' }, schema8),
    parent_js_expr_same: equal({ __jsExpr: 'same' }, { __jsExpr: 'same' }, schema8),
  })

  casePass(c)
}

function runCase4() {
  const c = 'case_4_v04_recursive_shared_sparse_proto_and_meta_free'

  const recursive = z.object({ value: z.string() }).extra('default', undefined)
  recursive.set('child', recursive)

  const shared = z.object({ value: z.string().volatile() })
  const schema6 = z.object({ first: shared, second: shared })

  const schema9 = z.object({ list: z.array(z.string()), live: z.string().volatile() })
  const before = { list: Array(1), live: 'before' }
  const after = { list: ['new'], live: 'after' }

  trace(c, 1, 'vitest6_9_recursive_shared_and_sparse', {
    recursive_diff_top: equal({ value: 'old' }, { value: 'new' }, recursive),
    recursive_diff_child: equal(
      { value: 'same', child: { value: 'a' } },
      { value: 'same', child: { value: 'b' } },
      recursive,
    ),
    shared_dag_both_volatile: equal(
      {},
      { first: { value: 'one' }, second: { value: 'two' } },
      schema6,
    ),
    sparse_fwd_false: equal(before, after, schema9),
    sparse_rev_false: equal(after, before, schema9),
  })

  const schema10 = z.object({ live: z.string().volatile() })
  const protoDiffs: boolean[] = []
  const protoSames: boolean[] = []
  for (const key of ['constructor', 'toString', '__proto__']) {
    const prev = { [key]: 'first', live: 'old' }
    protoDiffs.push(equal(prev, { [key]: 'second', live: 'new' }, schema10))
    protoSames.push(equal(prev, { [key]: 'first', live: 'new' }, schema10))
  }

  const schema11 = new z<unknown>(
    JSON.parse(
      '{"type":"object","dict":{"nested":{"type":"object","dict":{"enabled":{"type":"boolean"}}}}}',
    ) as z<unknown>,
  )

  trace(c, 2, 'vitest10_11_proto_keys_and_meta_free_schema', {
    proto_diffs: protoDiffs,
    proto_sames: protoSames,
    meta_free_diff: equal({ nested: { enabled: true } }, { nested: { enabled: false } }, schema11),
    meta_free_same: equal({ nested: { enabled: true } }, { nested: { enabled: true } }, schema11),
  })

  casePass(c)
}

runCase1()
runCase2()
runCase3()
runCase4()
console.log('ALL_SPEC_PASS|4')
