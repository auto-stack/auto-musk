// Behavioral trace probe for PLAN-172 (`@deepseek-ai/dsh-tool-fs-search` Slice 2/2).
import { sep } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { MAX_TIMER_DELAY_MS } from '@deepseek-ai/dsh-timeout'
import * as toolFsSearch from './rc/packages/fs/tool-fs-search/src/index.ts'
import {
  GLOB_MAX_RESULTS,
  GLOB_VCS_EXCLUDES,
  GREP_MAX_LINE_BYTES,
  GREP_MAX_MATCHES,
  buildGlobCommand,
  buildGrepCommand,
  formatGlobOutput,
  formatGrepMatches,
  formatGrepOutput,
  parseGlobArgs,
  parseGrepArgs,
  parseGrepMatches,
  presentGlobCall,
  presentGlobResult,
  presentGrepCall,
  presentGrepResult,
  sampleAcrossTopLevel,
} from './rc/packages/fs/tool-fs-search/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function captureThrow(fn: () => unknown): { ok: boolean; name?: string; code?: string; message?: string } {
  try {
    fn()
    return { ok: true }
  } catch (err: unknown) {
    const e = err as { name?: string; code?: string; message?: string }
    return { ok: false, name: e.name, code: e.code, message: e.message }
  }
}

async function captureReject(p: Promise<unknown>): Promise<{ ok: boolean; message?: string }> {
  try {
    await p
    return { ok: true }
  } catch (err: unknown) {
    const e = err as { message?: string }
    return { ok: false, message: e.message }
  }
}

function makeReader(text: string) {
  return { readFrom: () => ({ text, lossy: false, nextOffset: text.length }) }
}

function case1(): void {
  const cid = 'case_1_glob_args_cmd_and_sampling'
  const parsedOk = parseGlobArgs({ pattern: 'src/**/*.ts', path: 'pkg' })
  const parsedNoPath = parseGlobArgs({ pattern: '*.ts' })
  const errBlankPat = captureThrow(() => parseGlobArgs({ pattern: '   ' }))
  const errBlankPath = captureThrow(() => parseGlobArgs({ pattern: '*.ts', path: ' \t ' }))
  const cmdPruned = buildGlobCommand({ pattern: 'packages/core/packages/src/*.ts' })
  const cmdWithPath = buildGlobCommand({ pattern: '*.md', path: 'docs dir' })
  const cmdSkipVcs = buildGlobCommand({ pattern: '.git/*.ts' })
  emit(cid, 1, 'glob_args_cmd', {
    maxResults: GLOB_MAX_RESULTS,
    vcsCount: GLOB_VCS_EXCLUDES.length,
    parsedOk,
    parsedNoPath,
    errBlankPat,
    errBlankPath,
    cmdPruned,
    cmdWithPath,
    cmdSkipVcs,
  })

  const w = (s: string) => s.replaceAll('/', sep)
  const paths = ['v/a', 'v/b', 'v/c', 'v/d', 'src/e', 'guide/f'].map(w)
  const s3 = sampleAcrossTopLevel(paths, 3)
  const s5 = sampleAcrossTopLevel(paths, 5)
  const sRoot = sampleAcrossTopLevel(['root/a/one', 'root/a/two', 'root/b/one'].map(w), 2, 'root')
  const sAbs = sampleAcrossTopLevel(['/out/a', '/out/b', '/away/c'].map(w), 2)
  const fmtSampled = formatGlobOutput(s3, 6, { locator: 'spill://g1', retrievalHint: 'Read it.' })
  const fmtNoSpill = formatGlobOutput(s5, 6, undefined)
  const pCall = presentGlobCall({ pattern: '*.ts', path: 'src' })
  const pResBad = presentGlobResult({ pattern: '*.ts' }, { content: [], isError: true })
  const pResShape = presentGlobResult({ pattern: '*.ts' }, {
    content: [],
    isError: false,
    meta: { shape: 'matches', files: [], truncated: false, total: 0 },
  })
  const pResOk = presentGlobResult({ pattern: '*.ts' }, {
    content: [],
    isError: false,
    meta: { shape: 'paths', paths: ['a.ts'], truncated: false, total: 1 },
  })
  emit(cid, 2, 'glob_sample_format_present', {
    s3,
    s5,
    sRoot,
    sAbs,
    fmtSampled,
    fmtNoSpill,
    pCall,
    pResBad: pResBad === undefined ? null : pResBad,
    pResShape: pResShape === undefined ? null : pResShape,
    pResOk,
  })
  console.log(`CASE_PASS|${cid}`)
}

function case2(): void {
  const cid = 'case_2_grep_args_parse_and_format'
  const okWs = parseGrepArgs({ pattern: '  ', include: '' })
  const okBrace = parseGrepArgs({ pattern: 'foo', path: 'src', include: '*.{ts,tsx}' })
  const errEmpty = captureThrow(() => parseGrepArgs({ pattern: '' }))
  const errNeg = captureThrow(() => parseGrepArgs({ pattern: 'foo', include: '!*.min.js' }))
  const errList = captureThrow(() => parseGrepArgs({ pattern: 'foo', include: '*.ts,*.js' }))
  const errBlankInc = captureThrow(() => parseGrepArgs({ pattern: 'foo', include: '   ' }))
  const cmd = buildGrepCommand(okBrace)
  emit(cid, 1, 'grep_args_cmd', {
    maxMatches: GREP_MAX_MATCHES,
    maxLineBytes: GREP_MAX_LINE_BYTES,
    okWs,
    okBrace,
    errEmpty,
    errNeg,
    errList,
    errBlankInc,
    cmd,
  })

  const ndjson = [
    JSON.stringify({ type: 'begin', data: { path: { text: 'a.ts' } } }),
    JSON.stringify({ type: 'match', data: { path: { text: 'a.ts' }, line_number: 2, lines: { text: 'hello\r\n' } } }),
    JSON.stringify({ type: 'match', data: { path: { text: 'b.bin' }, line_number: 5, lines: { bytes: 'AQID' } } }),
    JSON.stringify({ type: 'match', data: { path: { text: 'a.ts' }, line_number: 9, lines: { text: 'world\n' } } }),
    JSON.stringify({ type: 'summary', data: {} }),
  ].join('\n')
  const parsed = parseGrepMatches(ndjson)
  const errBadJson = captureThrow(() => parseGrepMatches('{"type":"match"'))
  const errNoPath = captureThrow(() => parseGrepMatches(JSON.stringify({ type: 'match', data: { line_number: 1, lines: { text: 'x' } } })))
  const errTrailing = captureThrow(() => parseGrepMatches('{"type":"begin"} junk'))
  const body = formatGrepMatches(parsed)
  const fmtOne = formatGrepOutput({ items: [parsed[0]!], kept: 1, seen: 1, omitted: { kind: 'none' }, truncated: false }, undefined)
  const fmtTrunc = formatGrepOutput(
    { items: [parsed[0]!], kept: 1, seen: 3, omitted: { kind: 'exact', count: 2 }, truncated: true },
    { locator: 'spill://r1', retrievalHint: 'Open it.' },
  )
  const pCallEmpty = presentGrepCall({ pattern: 'foo', include: '' })
  const pCallFull = presentGrepCall({ pattern: 'foo', path: 'src', include: '*.ts' })
  const pResOk = presentGrepResult({ pattern: 'foo' }, {
    content: [],
    isError: false,
    meta: { shape: 'matches', files: [{ path: 'a.ts', matches: [{ lineNumber: 2, line: 'hello' }] }], truncated: false, total: 1 },
  })
  emit(cid, 2, 'grep_parse_format_present', {
    parsed,
    errBadJson,
    errNoPath,
    errTrailing,
    body,
    fmtOne,
    fmtTrunc,
    pCallEmpty,
    pCallFull,
    pResOk,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_plugin_apply_and_post_execute'
  const ctx = new Context()
  const badZero = await captureReject(toolFsSearch.apply(ctx, {
    sampleOverCapGlobResults: true,
    globMaxResults: 0,
    grepMaxMatches: 250,
    grepMaxLineBytes: 2000,
    searchMetaMaxBytes: 65536,
    rawOutputMaxBytes: 20000000,
    graceMs: 3000,
    stderrMaxBytes: 65536,
    timeoutMs: 30000,
  }))
  const badGrace = await captureReject(toolFsSearch.apply(ctx, {
    sampleOverCapGlobResults: true,
    globMaxResults: 100,
    grepMaxMatches: 250,
    grepMaxLineBytes: 2000,
    searchMetaMaxBytes: 65536,
    rawOutputMaxBytes: 20000000,
    graceMs: MAX_TIMER_DELAY_MS + 1,
    stderrMaxBytes: 65536,
    timeoutMs: 30000,
  }))
  emit(cid, 1, 'plugin_meta_and_validation', {
    hasDefault: 'default' in toolFsSearch,
    name: toolFsSearch.name,
    inject: toolFsSearch.inject,
    badZero,
    badGrace,
  })

  const tools = new Map<string, any>()
  const sections: { name: string; order: number; text: (arg: { scope: unknown }) => string }[] = []
  const hooks: any[] = []
  let mode: 'glob' | 'grep' = 'glob'
  const runCtx = new Context()
  runCtx.provide('tools', {
    register(t: any) { tools.set(t.name, t) },
    get(n: string) { return tools.get(n) },
  } as never)
  runCtx.provide('systemPrompt', {
    getSectionOrder(k: string) { return k === 'TOOL_GLOB' ? 1400 : 1500 },
    section(s: any) { sections.push(s) },
  } as never)
  runCtx.provide('workingDirectory', {
    ensure: async () => 'C:\\ws',
  } as never)
  runCtx.provide('subprocess', {
    spawn() {
      const stdout = mode === 'glob'
        ? 'C:\\ws\\a\\1.ts\nC:\\ws\\b\\2.ts\nC:\\ws\\a\\3.ts\n'
        : [
            JSON.stringify({ type: 'match', data: { path: { text: 'C:\\ws\\a.ts' }, line_number: 1, lines: { text: 'hit 1\n' } } }),
            JSON.stringify({ type: 'match', data: { path: { text: 'C:\\ws\\a.ts' }, line_number: 2, lines: { text: 'hit 2\n' } } }),
            JSON.stringify({ type: 'match', data: { path: { text: 'C:\\ws\\b.ts' }, line_number: 3, lines: { text: 'hit 3\n' } } }),
          ].join('\n') + '\n'
      return {
        done: Promise.resolve({ exitCode: 0, signal: null }),
        collected: {
          stdout: makeReader(stdout),
          stderr: makeReader(''),
        },
        terminate: async () => {},
      }
    },
  } as never)
  runCtx.provide('spillStore', {
    saveText: async (req: { suggestedName: string; content: string }) => ({
      locator: `spill://${req.suggestedName}`,
      retrievalHint: `bytes=${req.content.length}`,
    }),
  } as never)
  const origOn = runCtx.on.bind(runCtx)
  runCtx.on = ((event: string, fn: any) => {
    if (event === 'tools/post-execute') hooks.push(fn)
    return origOn(event as never, fn)
  }) as typeof runCtx.on

  await toolFsSearch.apply(runCtx, {
    sampleOverCapGlobResults: true,
    globMaxResults: 2,
    grepMaxMatches: 2,
    grepMaxLineBytes: 2000,
    searchMetaMaxBytes: 65536,
    rawOutputMaxBytes: 20000000,
    graceMs: 3000,
    stderrMaxBytes: 65536,
    timeoutMs: 30000,
  })

  const globTool = tools.get('glob')
  const grepTool = tools.get('grep')
  const agentObj = { session: { header: { id: 's-1', cwd: 'C:\\ws' } } }
  const gExec = { name: 'glob', callId: 'c-1', agent: agentObj, parent: undefined, signal: new AbortController().signal }
  mode = 'glob'
  const gVal = await globTool.execute({ pattern: '*.ts' }, gExec)
  const gDec = await hooks[0](gExec, { isError: false, value: gVal }, async () => ({ kind: 'accept' }))

  const rExec = { name: 'grep', callId: 'c-2', agent: agentObj, parent: undefined, signal: new AbortController().signal }
  mode = 'grep'
  const rVal = await grepTool.execute({ pattern: 'hit' }, rExec)
  const rDec = await hooks[1](rExec, { isError: false, value: rVal }, async () => ({ kind: 'accept' }))

  emit(cid, 2, 'plugin_tools_execute_and_spill', {
    registered: [...tools.keys()].sort(),
    promptGlob: sections[0]!.text({ scope: undefined }),
    promptGrep: sections[1]!.text({ scope: undefined }),
    globValue: gVal,
    globSpillText: gDec.content[0].text,
    grepValue: rVal,
    grepSpillText: rDec.content[0].text,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  case1()
  case2()
  await case3()
  console.log('ALL_SPEC_PASS|3')
}

await main()
