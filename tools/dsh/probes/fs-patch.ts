import { applyHunks, parsePatch, PatchParseError, type PatchHunk } from '@deepseek-ai/dsh-fs-patch'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

function patch(...lines: string[]): string {
  return ['*** Begin Patch', ...lines, '*** End Patch'].join('\n')
}

function updateHunks(...body: string[]): PatchHunk[] {
  const [op] = parsePatch(patch('*** Update File: a', ...body))
  if (op?.kind !== 'update') throw new Error('expected update op')
  return op.hunks
}

function captureErr(fn: () => unknown): { name: string; lineNumber: number; message: string } {
  try {
    fn()
    return { name: 'NONE', lineNumber: -1, message: 'DID_NOT_THROW' }
  } catch (err) {
    if (err instanceof PatchParseError) {
      return { name: err.name, lineNumber: err.lineNumber, message: err.message }
    }
    return { name: 'OTHER', lineNumber: -1, message: String(err) }
  }
}

function toCodepoints(s: string): number[] {
  const out: number[] = []
  for (const ch of s) {
    out.push(ch.codePointAt(0)!)
  }
  return out
}

function case1(): void {
  const c = 'case_1_v01_parse_ops_heredoc_and_whitespace'
  const input = patch(
    '*** Add File: dir/a.txt', '+hello', '+',
    '*** Update File: dir/a.txt', '*** Move to: dir/b.txt',
    '@@ hello', '-hello', '+hi', '+there', ' same',
    '@@', ' last', '+tail', '*** End of File',
    '*** Delete File: /tmp/obsolete',
    '*** Add File: empty.txt',
  )
  const ops = parsePatch(input)
  const emptyOps = parsePatch(patch())
  trace(c, 1, 'ops_order_and_move', {
    ops,
    emptyCount: emptyOps.length,
  })

  const hd = `\n<<'EOF'\n${patch('*** Add File: $(x)', '+lit')}\nEOF\n`
  const hdOps = parsePatch(hd)
  const crlfOps = parsePatch(patch('*** Add File: a', '+a', '+b').replaceAll('\n', '\r\r\n'))
  const ws = '\u0085'
  const wsIn = `${ws}*** Begin Patch${ws}\n${ws}*** Update File: a${ws}\n*** Move to: b${ws}\n@@ anchor\uFEFF${ws}\n+${ws}\uFEFF${ws}\n*** End Patch${ws}`
  const wsOps = parsePatch(wsIn)
  const wsOp = wsOps[0]
  if (wsOp?.kind !== 'update') throw new Error('expected ws update op')
  const wsHunk = wsOp.hunks[0]!
  trace(c, 2, 'heredoc_and_unicode_ws', {
    hdOps,
    crlfOps,
    wsPath: wsOp.path,
    wsMoveTo: wsOp.moveTo,
    wsContextCps: toCodepoints(wsHunk.context ?? ''),
    wsNewLineCps: toCodepoints(wsHunk.newLines[0] ?? ''),
  })
  console.log(`CASE_PASS|${c}`)
}

function case2(): void {
  const c = 'case_2_v02_parse_eof_markers_and_diagnostics'
  const eofOps = parsePatch(patch(
    '*** Update File: a', '*** End of File', '@@', '-x', '+y', '*** End of File', '', '@@', '+z',
  ))
  const indOps = parsePatch(patch(
    '*** Update File: a',
    ' *** Add File: b',
    ' *** End Patch',
    ' *** Environment ID: e',
  ))
  trace(c, 1, 'eof_and_indented_markers', {
    eofOps,
    indOps,
  })

  const e1 = captureErr(() => parsePatch(`\n<<EOF\n${patch('*** Bad')}\nEOF`))
  const e2 = captureErr(() => parsePatch(patch('*** Environment ID: env1')))
  const e3 = captureErr(() => parsePatch(patch('*** Update File: a')))
  const e4 = captureErr(() => parsePatch(patch('*** End Patch', 'trailing')))
  trace(c, 2, 'diagnostics_line_numbers', {
    badLine: e1,
    envId: e2,
    noHunk: e3,
    afterEnd: e4,
  })
  console.log(`CASE_PASS|${c}`)
}

function case3(): void {
  const c = 'case_3_v03_apply_passes_eof_and_sentinel'
  const rExact = applyHunks('a\nb\n', updateHunks('-b', '+B'))
  const rTrail = applyHunks('a  \n', updateHunks('-a\t', '+A'))
  const rBoth = applyHunks('  x\t\n', updateHunks('-x', '+X'))
  const rPunct = applyHunks('a\u2014b \u201Chi\u201D\u00A0\u2019\n', updateHunks('-a-b "hi" \'', '+done'))
  trace(c, 1, 'four_pass_and_punctuation', {
    exact: rExact,
    trail: rTrail,
    both: rBoth,
    punct: rPunct,
  })

  const rEof = applyHunks('a\nb\na\n', updateHunks('-a', '+A', '*** End of File'))
  const rSent = applyHunks('keep\ntail', updateHunks('-tail', '-', '+NEW', '+'))
  const rIns = applyHunks('a\nb\n', updateHunks('+tail'))
  const rEmpty0 = applyHunks('', [])
  const rEmpty1 = applyHunks('a', [])
  const rEmpty2 = applyHunks('a\n\n', [])
  trace(c, 2, 'eof_sentinel_and_empty_old', {
    eof: rEof,
    sent: rSent,
    ins: rIns,
    e0: rEmpty0,
    e1: rEmpty1,
    e2: rEmpty2,
  })
  console.log(`CASE_PASS|${c}`)
}

function case4(): void {
  const c = 'case_4_v04_apply_ordering_and_failure_detachment'
  const rMulti = applyHunks('a\nb\n', updateHunks('+one', '@@', '+two'))
  const fLong = applyHunks('one\n', updateHunks('-a', '-b', '-c'))
  const fCtx = applyHunks('a\n', updateHunks('@@ missing', '-a', '+b'))
  const fEof = applyHunks('x\ny\n', updateHunks('-x', '+X', '*** End of File'))
  const fBom = applyHunks('\uFEFFa\n', updateHunks('-a', '+b'))
  const fCr = applyHunks('a\rb', updateHunks('-a', '-b', '+c'))
  trace(c, 1, 'stable_multi_hunk_and_failures', {
    multi: rMulti,
    fLong,
    fCtx,
    fEof,
    fBom,
    fCr,
  })

  const hunks = updateHunks('-missing', '+rep')
  const fDet = applyHunks('other\n', hunks)
  if (!fDet.ok) fDet.failure.pattern.push('caller annotation')
  const hunksStillIntact = JSON.stringify(hunks[0]?.oldLines) === JSON.stringify(['missing'])
  trace(c, 2, 'failure_pattern_detached', {
    failOk: fDet.ok,
    hunksStillIntact,
  })
  console.log(`CASE_PASS|${c}`)
}

function main(): void {
  case1()
  case2()
  case3()
  case4()
  console.log('ALL_SPEC_PASS|4')
}

main()
