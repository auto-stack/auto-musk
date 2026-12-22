import {
  ItemRetainer,
  TextRetainer,
  describeOmitted,
  formatRetentionNotice,
  truncateWithoutSplittingSurrogatePair,
} from '@deepseek-ai/dsh-output-retention'

function emit(case_id: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ case: case_id, step, op, ...payload }))
}

function tryMsg(fn: () => unknown): string {
  try {
    fn()
    return 'ok'
  } catch (e: unknown) {
    return e instanceof Error ? e.message : String(e)
  }
}

function case1(): void {
  const id = 'case_1_v01_item_retainer_and_budget'
  const r = new ItemRetainer<string>({ kind: 'head', maxItems: 2 })
  const d1 = r.push('a')
  const d2 = r.push('b')
  const d3 = r.push('c')
  r.push('d')
  const fin = r.finish()
  emit(id, 1, 'item_head', {
    d1k: d1.kept,
    d2t: d2.truncated,
    d3k: d3.kept,
    d3t: d3.truncated,
    seen: fin.seen,
    kept: fin.kept,
    om: fin.omitted,
  })
  const rz = new ItemRetainer<string>({ kind: 'head', maxItems: 0 })
  const dz = rz.push('x')
  const finz = rz.finish()
  emit(id, 2, 'item_zero_and_err', {
    dzk: dz.kept,
    zOm: finz.omitted,
    eNeg: tryMsg(() => new ItemRetainer({ kind: 'head', maxItems: -1 })),
    eFlt: tryMsg(() => new ItemRetainer({ kind: 'head', maxItems: 1.5 })),
    eTxt: tryMsg(() => new TextRetainer({ kind: 'head', maxBytes: -2 })),
  })
  console.log(`CASE_PASS|${id}`)
}

function case2(): void {
  const id = 'case_2_v02_text_retainer_head_and_tail'
  const rh = new TextRetainer({ kind: 'head', maxBytes: 5 })
  const h1 = rh.push('abc')
  const h2 = rh.push('defg')
  const h3 = rh.push('hi')
  const fh = rh.finish()
  emit(id, 1, 'text_head', {
    h1k: h1.kept,
    h2k: h2.kept,
    h2t: h2.truncated,
    h3k: h3.kept,
    text: fh.text,
    om: fh.omittedBytes,
  })
  const rt = new TextRetainer({ kind: 'tail', maxBytes: 4 })
  rt.push('abcdef')
  rt.push('gh')
  const ft = rt.finish()
  const rz = new TextRetainer({ kind: 'head', maxBytes: 0 })
  rz.push('abc')
  const fz = rz.finish()
  emit(id, 2, 'text_tail_and_zero', {
    tailText: ft.text,
    tailOm: ft.omittedBytes,
    zeroText: fz.text,
    zeroOm: fz.omittedBytes,
  })
  console.log(`CASE_PASS|${id}`)
}

function case3(): void {
  const id = 'case_3_v03_head_tail_and_utf8_boundaries'
  const rht = new TextRetainer({ kind: 'headTail', headBytes: 3, tailBytes: 3 })
  rht.push('0123456789')
  const fht = rht.finish()
  const rspan = new TextRetainer({ kind: 'headTail', headBytes: 1, tailBytes: 1 })
  rspan.push(new Uint8Array([0xC3, 0xA9]))
  const fspan = rspan.finish()
  emit(id, 1, 'head_tail_basic', {
    text: fht.text,
    om: fht.omittedBytes,
    spanText: fspan.text,
    spanTrunc: fspan.truncated,
  })
  const reh = new TextRetainer({ kind: 'head', maxBytes: 3 })
  reh.push(new Uint8Array([0xF0, 0x9F, 0x98, 0x80]))
  const feh = reh.finish()
  const ret = new TextRetainer({ kind: 'tail', maxBytes: 3 })
  ret.push(new Uint8Array([0xF0, 0x9F, 0x98, 0x80]))
  const fet = ret.finish()
  const rstray = new TextRetainer({ kind: 'head', maxBytes: 4 })
  rstray.push(new Uint8Array([0x80, 0x80, 0x80, 0x80, 0x41]))
  const fstray = rstray.finish()
  emit(id, 2, 'utf8_cuts', {
    hText: feh.text,
    hOm: feh.omittedBytes,
    tText: fet.text,
    tOm: fet.omittedBytes,
    strayLen: fstray.text.length,
    strayOm: fstray.omittedBytes,
  })
  console.log(`CASE_PASS|${id}`)
}

function case4(): void {
  const id = 'case_4_v04_notices_and_surrogate_truncation'
  const notice = {
    scope: 'bash',
    strategy: 'headTail' as const,
    unit: 'bytes' as const,
    limit: { head: 2, tail: 2 },
    kept: 4,
    omitted: { kind: 'exact' as const, count: 3 },
  }
  const full = formatRetentionNotice(notice, (n) => {
    const lim = n.limit as { head: number; tail: number }
    return `Kept ${n.kept} (${lim.head}/${lim.tail}).`
  })
  const onlyOm = formatRetentionNotice(notice, () => '')
  emit(id, 1, 'notices', {
    none: describeOmitted({ kind: 'none' }, 'items'),
    exact: describeOmitted({ kind: 'exact', count: 3 }, 'items'),
    unknown: describeOmitted({ kind: 'unknown' }, 'bytes'),
    full,
    onlyOm,
  })
  const emojiStr = 'a\u{1F600}b'
  emit(id, 2, 'surrogate_trunc', {
    c1: truncateWithoutSplittingSurrogatePair(emojiStr, 2),
    c2: truncateWithoutSplittingSurrogatePair(emojiStr, 3),
    c3: truncateWithoutSplittingSurrogatePair(emojiStr, 10),
  })
  console.log(`CASE_PASS|${id}`)
}

case1()
case2()
case3()
case4()
console.log('ALL_SPEC_PASS|4')
