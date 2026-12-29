// Behavioral trace probe for PLAN-171 (`@deepseek-ai/dsh-tool-fs-search` core slice).
import { Context } from '@deepseek-ai/cordis'
import { acceptedDirectCallValue } from './rc/packages/fs/tool-fs-search/src/direct-call.ts'
import {
  RAW_OUTPUT_MAX_BYTES,
  SEARCH_GRACE_MS,
  SEARCH_META_MAX_BYTES,
  SEARCH_STDERR_MAX_BYTES,
  SEARCH_TIMEOUT_MS,
  SearchError,
  previewLine,
  retainGlobPaths,
  retainGrepMatches,
  runRipgrep,
  toWorkdirRelative,
  trySaveFormattedResult,
} from './rc/packages/fs/tool-fs-search/src/search-core.ts'
import {
  globSearchMeta,
  grepSearchMeta,
  groupMatchesByFile,
  searchViewFromMeta,
} from './rc/packages/fs/tool-fs-search/src/presentation.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function makeReader(text: string, lossy = false) {
  return { readFrom: () => ({ text, lossy, nextOffset: text.length }) }
}

async function case1(): Promise<void> {
  const cid = 'case_1_direct_call_and_constants'
  const tool = { name: 'grep' }
  const otherTool = { name: 'grep' }
  let live = tool
  const ctx = new Context()
  ctx.provide('tools', { get: () => live })

  const baseExec = { name: 'grep', agent: undefined, parent: undefined }
  const baseRes = { isError: false, value: { ok: 1 } }

  const ok = acceptedDirectCallValue(ctx, tool as never, baseExec as never, baseRes as never, { kind: 'accept' } as never)
  const rejKind = acceptedDirectCallValue(ctx, tool as never, baseExec as never, baseRes as never, { kind: 'reject' } as never)
  const hasVal = acceptedDirectCallValue(ctx, tool as never, baseExec as never, baseRes as never, { kind: 'accept', value: undefined } as never)
  const hasContent = acceptedDirectCallValue(ctx, tool as never, baseExec as never, baseRes as never, { kind: 'accept', content: [] } as never)
  const hasParent = acceptedDirectCallValue(ctx, tool as never, { ...baseExec, parent: {} } as never, baseRes as never, { kind: 'accept' } as never)
  const isErr = acceptedDirectCallValue(ctx, tool as never, baseExec as never, { ...baseRes, isError: true } as never, { kind: 'accept' } as never)
  live = otherTool
  const wrongOwner = acceptedDirectCallValue(ctx, tool as never, baseExec as never, baseRes as never, { kind: 'accept' } as never)

  const err = new SearchError('bad', 'SEARCH_INVALID_PATTERN', { cause: new Error('inner') })

  emit(cid, 1, 'constants_and_error', {
    rawMax: RAW_OUTPUT_MAX_BYTES,
    timeoutMs: SEARCH_TIMEOUT_MS,
    stderrMax: SEARCH_STDERR_MAX_BYTES,
    graceMs: SEARCH_GRACE_MS,
    metaMax: SEARCH_META_MAX_BYTES,
    errName: err.name,
    errCode: err.code,
    hasCause: err.cause instanceof Error,
  })
  emit(cid, 2, 'direct_call_gates', {
    ok: ok !== undefined,
    rejKind: rejKind === undefined,
    hasVal: hasVal === undefined,
    hasContent: hasContent === undefined,
    hasParent: hasParent === undefined,
    isErr: isErr === undefined,
    wrongOwner: wrongOwner === undefined,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_search_core_paths_retention_and_ripgrep'
  const relInside = toWorkdirRelative('C:\\ws\\src\\a.ts', 'C:\\ws')
  const relSelf = toWorkdirRelative('C:\\ws', 'C:\\ws')
  const relOutside = toWorkdirRelative('C:\\other\\x.ts', 'C:\\ws')
  const relPass = toWorkdirRelative('src\\a.ts', 'C:\\ws')

  const pvExact = previewLine('abc', 3)
  const pvUtf8 = previewLine('错误-é!', 7) // 错误 = 6 bytes, '-' = 1 byte -> 7 bytes, 'é' excluded

  const rg = retainGrepMatches([
    { path: 'a.ts', lineNumber: 1, line: 'hello😀world' },
    { path: 'b.ts', lineNumber: 2, line: 'second' },
  ], 1, 7) // 'hello' = 5 bytes, 😀 = 4 bytes -> 9 > 7 -> 'hello (line truncated)'
  const rgl = retainGlobPaths(['a.ts', 'b.ts', 'c.ts'], 2)

  emit(cid, 1, 'paths_and_retention', {
    relInside,
    relSelf,
    relOutside,
    relPass,
    pvExact,
    pvUtf8,
    rg,
    rgl,
  })

  // runRipgrep: ok, noMatches, invalid pattern, overflow, pre-aborted
  let nextExit = 0
  let nextOut = 'a.ts\n'
  let nextErr = ''
  let nextLossy = false
  const ctx = new Context()
  ctx.provide('workingDirectory', { async ensure() { return 'C:\\ws' } })
  ctx.provide('subprocess', {
    spawn() {
      return {
        collected: {
          stdout: makeReader(nextOut, nextLossy),
          stderr: makeReader(nextErr, false),
        },
        done: Promise.resolve({ exitCode: nextExit, signal: null }),
        terminate() {},
      }
    },
  })
  const agent = { session: { header: { id: 'sess-1' } } }
  const okRun = await runRipgrep(ctx, { signal: new AbortController().signal, agent, name: 'glob', callId: 'c1' } as never, 'glob', ['--files'], 100, 1000, 100)

  nextExit = 1
  nextOut = ''
  const emptyRun = await runRipgrep(ctx, { signal: new AbortController().signal, agent, name: 'glob', callId: 'c2' } as never, 'glob', ['--files'], 100, 1000, 100)

  nextExit = 2
  nextErr = 'Regex Parse Error: unclosed'
  let invCode: string | null = null
  try {
    await runRipgrep(ctx, { signal: new AbortController().signal, agent, name: 'grep', callId: 'c3' } as never, 'grep', ['['], 100, 1000, 100)
  } catch (e) {
    invCode = (e as { code?: string }).code ?? null
  }

  nextExit = 0
  nextOut = 'x'
  nextLossy = true
  let ovfCode: string | null = null
  try {
    await runRipgrep(ctx, { signal: new AbortController().signal, agent, name: 'grep', callId: 'c4' } as never, 'grep', ['x'], 10, 1000, 100)
  } catch (e) {
    ovfCode = (e as { code?: string }).code ?? null
  }

  const ac = new AbortController()
  ac.abort()
  let abCode: string | null = null
  try {
    await runRipgrep(ctx, { signal: ac.signal, agent, name: 'grep', callId: 'c5' } as never, 'grep', ['x'], 10, 1000, 100)
  } catch (e) {
    abCode = (e as { code?: string }).code ?? null
  }

  emit(cid, 2, 'run_ripgrep_outcomes', {
    okRun,
    emptyRun,
    invCode,
    ovfCode,
    abCode,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_presentation_and_spill'
  const grouped = groupMatchesByFile([
    { path: 'a.ts', lineNumber: 1, line: 'one' },
    { path: 'b.ts', lineNumber: 5, line: 'two' },
    { path: 'a.ts', lineNumber: 9, line: 'three' },
  ])
  const mFull = grepSearchMeta({
    items: [
      { path: 'a.ts', lineNumber: 1, line: 'alpha' },
      { path: 'b.ts', lineNumber: 2, line: 'beta' },
    ],
    truncated: false,
    seen: 2,
  }, 1024)
  const mCapped = grepSearchMeta({
    items: [
      { path: 'a.ts', lineNumber: 1, line: 'alpha' },
      { path: 'b.ts', lineNumber: 2, line: 'beta-very-long-line' },
    ],
    truncated: false,
    seen: 2,
  }, 95)
  const pCapped = globSearchMeta({
    items: ['one.ts', 'two-longer-path.ts', 'three-even-longer.ts'],
    truncated: false,
    seen: 3,
  }, 60)

  const vMatch = searchViewFromMeta(mFull)
  const vEmpty = searchViewFromMeta({ shape: 'paths', paths: [], truncated: false, total: 0 })
  const vBad = searchViewFromMeta({ shape: 'paths', paths: [1], truncated: false, total: 1 })

  emit(cid, 1, 'presentation_meta_and_narrow', {
    grouped,
    mFull,
    mCapped,
    pCapped,
    vMatch,
    vEmpty,
    vBadIsUndef: vBad === undefined,
  })

  // trySaveFormattedResult: no owner, no spillStore, ok, failing saveText
  const warns: string[] = []
  const ctxNoSpill = new Context()
  const baseWarn = ctxNoSpill.logger.warn.bind(ctxNoSpill.logger)
  ctxNoSpill.logger.warn = ((m: string) => { warns.push(m); baseWarn(m) }) as never
  const noOwner = await trySaveFormattedResult(ctxNoSpill, { name: 'grep', callId: 'c1' } as never, 'grep.txt', 'data')
  const noStore = await trySaveFormattedResult(ctxNoSpill, { name: 'grep', callId: 'c2', agent: { session: { header: { id: 's1' } } } } as never, 'grep.txt', 'data')

  const ctxSpill = new Context()
  let shouldFail = false
  ctxSpill.provide('spillStore', {
    async saveText(save: { suggestedName: string }) {
      if (shouldFail) throw new Error('disk full')
      return { id: 'sp-1', suggestedName: save.suggestedName }
    },
  })
  const saved = await trySaveFormattedResult(ctxSpill, { name: 'grep', callId: 'c3', agent: { session: { header: { id: 's1' } } } } as never, 'grep.txt', 'data')
  shouldFail = true
  const failed = await trySaveFormattedResult(ctxSpill, { name: 'grep', callId: 'c4', agent: { session: { header: { id: 's1' } } } } as never, 'grep.txt', 'data')

  emit(cid, 2, 'try_save_formatted_result', {
    noOwnerUndef: noOwner === undefined,
    noStoreUndef: noStore === undefined,
    warnCount: warns.length,
    savedId: (saved as { id?: string } | undefined)?.id ?? null,
    failedUndef: failed === undefined,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  console.log('ALL_SPEC_PASS|3')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
