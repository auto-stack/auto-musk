// Behavioral trace probe for PLAN-173 (`@deepseek-ai/dsh-tool-lsp`).
import { Context } from '@deepseek-ai/cordis'
import { MAX_TIMER_DELAY_MS } from '@deepseek-ai/dsh-timeout'
import * as toolLsp from './rc/packages/lsp/tool-lsp/src/index.ts'
import {
  DEFAULT_LSP_TOOL_TIMEOUT_MS,
  DEFAULT_MAX_LOCATIONS,
  DEFAULT_MAX_RESULT_CHARS,
  LSP_OPERATIONS,
  LSP_PROMPT_TEXT,
  formatHover,
  formatLocations,
  parseLspArgs,
  presentLspCall,
  renderUri,
} from './rc/packages/lsp/tool-lsp/src/index.ts'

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

async function captureReject(p: Promise<unknown>): Promise<{ ok: boolean; name?: string; code?: string; message?: string }> {
  try {
    await p
    return { ok: true }
  } catch (err: unknown) {
    const e = err as { name?: string; code?: string; message?: string }
    return { ok: false, name: e.name, code: e.code, message: e.message }
  }
}

function case1(): void {
  const cid = 'case_1_args_and_render_uri'
  const okDef = parseLspArgs({ operation: 'goToDefinition', file_path: 'src/a.ts', line: 3, character: 5 })
  const errOp = captureThrow(() => parseLspArgs({ operation: 'rename', file_path: 'a.ts', line: 1, character: 1 }))
  const errBlank = captureThrow(() => parseLspArgs({ operation: 'hover', file_path: '   ', line: 1, character: 1 }))
  const errLine = captureThrow(() => parseLspArgs({ operation: 'hover', file_path: 'a.ts', line: 0, character: 1 }))
  const errFrac = captureThrow(() => parseLspArgs({ operation: 'hover', file_path: 'a.ts', line: 1, character: 1.5 }))
  emit(cid, 1, 'parse_lsp_args', {
    ops: LSP_OPERATIONS,
    maxLocations: DEFAULT_MAX_LOCATIONS,
    maxResultChars: DEFAULT_MAX_RESULT_CHARS,
    okDef,
    errOp,
    errBlank,
    errLine,
    errFrac,
  })

  emit(cid, 2, 'render_uri', {
    posixIn: renderUri('file:///home/u/proj/src/a.ts', 'file:///home/u/proj'),
    posixOut: renderUri('file:///home/u/other/b.ts', 'file:///home/u/proj'),
    rootSelf: renderUri('file:///home/u/proj', 'file:///home/u/proj'),
    dotGen: renderUri('file:///home/u/proj/..generated/a.ts', 'file:///home/u/proj'),
    winIn: renderUri('file:///C:/WORKSPACE/src/a.ts', 'file:///c:/workspace'),
    winOtherDrive: renderUri('file:///D:/lib/b.ts', 'file:///C:/workspace'),
    uncIn: renderUri('file://SERVER/share/workspace/src/A.ts', 'file://server/Share/Workspace'),
    uncOther: renderUri('file://other/share/b.ts', 'file://server/share/workspace'),
    crossWorld1: renderUri('file:///a.ts', 'file://server/'),
    crossWorld2: renderUri('file:///', 'file:///C:/workspace'),
    posixBs: renderUri('file:///home/u/proj/dir%5Cname/a.ts', 'file:///home/u/proj'),
    winBadBs: renderUri('file:///C:/workspace/bad%5Cpath', 'file:///C:/workspace'),
    badHost: renderUri('file://[', 'file:///home/u/proj'),
    badPct: renderUri('file:///a.ts', 'file:///bad%ZZ'),
    badSlash: renderUri('file:///bad%2Fpath', 'file:///home/u/proj'),
    badNul: renderUri('file:///bad%00path', 'file:///home/u/proj'),
    nonFile: renderUri('untitled:Untitled-1', 'file:///home/u/proj'),
  })
  console.log(`CASE_PASS|${cid}`)
}

function case2(): void {
  const cid = 'case_2_format_and_present'
  const ws = 'file:///home/u/proj'
  const loc = (uri: string, line: number, character = 0) => ({
    uri,
    range: { start: { line, character }, end: { line, character: character + 1 } },
  })
  const empty = formatLocations([], ws, DEFAULT_MAX_LOCATIONS, DEFAULT_MAX_RESULT_CHARS)
  const grouped = formatLocations(
    [loc(`${ws}/a.ts`, 0, 0), loc(`${ws}/b.ts`, 2, 1), loc(`${ws}/a.ts`, 4, 2)],
    ws,
    DEFAULT_MAX_LOCATIONS,
    DEFAULT_MAX_RESULT_CHARS,
  )
  const omitOne = formatLocations([loc(`${ws}/a.ts`, 0), loc(`${ws}/a.ts`, 1)], ws, 1, DEFAULT_MAX_RESULT_CHARS)
  const omitMany = formatLocations(
    [loc(`${ws}/a.ts`, 0), loc(`${ws}/a.ts`, 1), loc(`${ws}/a.ts`, 2), loc(`${ws}/a.ts`, 3)],
    ws,
    2,
    DEFAULT_MAX_RESULT_CHARS,
  )
  const truncLoc = formatLocations([loc('custom:' + 'x'.repeat(120), 0)], ws, 1, 60)
  emit(cid, 1, 'format_locations', { empty, grouped, omitOne, omitMany, truncLoc })

  emit(cid, 2, 'format_hover_and_present', {
    hoverNull: formatHover(null, DEFAULT_MAX_RESULT_CHARS),
    hoverShort: formatHover({ contents: 'x: number' }, DEFAULT_MAX_RESULT_CHARS),
    hoverTrunc: formatHover({ contents: 'a'.repeat(100) }, 60),
    hoverTiny: formatHover({ contents: 'a'.repeat(100) }, 10),
    presentCall: presentLspCall({ operation: 'findReferences', file_path: 'a.ts', line: 3, character: 7 }),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_plugin_apply_and_execute'
  const badCtx = new Context()
  const badMax = captureThrow(() => toolLsp.apply(badCtx, {
    maxLocations: 0,
    maxResultChars: 16000,
    timeoutMs: 60000,
  }))
  const badTimer = captureThrow(() => toolLsp.apply(badCtx, {
    maxLocations: 100,
    maxResultChars: 16000,
    timeoutMs: MAX_TIMER_DELAY_MS + 1,
  }))
  emit(cid, 1, 'plugin_meta_and_validation', {
    hasDefault: 'default' in toolLsp,
    name: toolLsp.name,
    inject: toolLsp.inject,
    defaultTimeout: DEFAULT_LSP_TOOL_TIMEOUT_MS,
    promptLen: LSP_PROMPT_TEXT.length,
    badMax,
    badTimer,
  })

  const tools = new Map<string, any>()
  const sections: any[] = []
  const seenQueries: any[] = []
  const runCtx = new Context()
  runCtx.provide('tools', {
    register(t: any) { tools.set(t.name, t) },
    get(n: string) { return tools.get(n) },
  } as never)
  runCtx.provide('systemPrompt', {
    getSectionOrder() { return 2200 },
    section(s: any) { sections.push(s) },
  } as never)
  runCtx.provide('workingDirectory', {
    ensure: async () => '/virtual/ws',
  } as never)
  runCtx.provide('lsp', {
    query: async (req: any) => {
      seenQueries.push(req)
      if (req.operation === 'hover') {
        return { kind: 'hover', hover: { contents: 'const x: number' } }
      }
      return {
        kind: 'locations',
        locations: [{ uri: 'file:///virtual/ws/a.ts', range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } } }],
        resolvedWorkspaceUri: 'file:///virtual/ws',
      }
    },
  } as never)

  toolLsp.apply(runCtx, { maxLocations: 100, maxResultChars: 16000, timeoutMs: 5000 })
  const tool = tools.get('lsp')
  const badArgs = await captureReject(tool.execute({ operation: 'rename', file_path: 'a.ts', line: 1, character: 1 }, { signal: new AbortController().signal }))
  const noAgent = await captureReject(tool.execute({ operation: 'hover', file_path: 'a.ts', line: 1, character: 1 }, { signal: new AbortController().signal }))
  const locRes = await tool.execute(
    { operation: 'goToDefinition', file_path: 'a.ts', line: 2, character: 4 },
    { agent: { session: { header: { cwd: '/virtual/ws' } } }, signal: new AbortController().signal },
  )
  const locRendered = tool.output.render({}, locRes)
  const hovRes = await tool.execute(
    { operation: 'hover', file_path: 'a.ts', line: 1, character: 1 },
    { agent: { session: { header: { cwd: '/virtual/ws' } } }, signal: new AbortController().signal },
  )
  const hovRendered = tool.output.render({}, hovRes)

  emit(cid, 2, 'plugin_execute_and_render', {
    timeoutMs: tool.timeoutMs,
    sectionName: sections[0]!.name,
    sectionOrder: sections[0]!.order,
    badArgs,
    noAgent,
    seenQueries,
    locRes,
    locRendered,
    hovRes,
    hovRendered,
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
