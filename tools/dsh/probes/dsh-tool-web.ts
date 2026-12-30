// Behavioral trace probe for PLAN-190 (`@deepseek-ai/dsh-tool-web` Slice 2/2, 4/4 closure).
import {
  Config,
  DEFAULT_FETCH_MAX_OUTPUT_CHARS,
  DEFAULT_WEB_TOOL_TIMEOUT_MS,
  WEB_SEARCH_MAX_QUERIES,
  WEB_SEARCH_MAX_RESULTS,
  apply,
  formatSearchOutput,
  inject,
  name,
  presentSearchCall,
  presentSearchResult,
  searchMetaFromResult,
  searchMetaFromValue,
} from './rc/packages/web/tool-web/src/index.ts'
import { parseSearchArgs } from './rc/packages/web/tool-web/src/search.ts'

function emit(caseId: string, step: number, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, op: caseId, step, ...fields })}`)
}

function captureErr(fn: () => unknown): string {
  try {
    fn()
    return 'NO_ERROR'
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

function case1PluginConfigAndValidation(): void {
  const cid = 'case_1_plugin_config_and_validation'
  const defaults = Config({})
  emit(cid, 1, {
    name,
    inject,
    defaultTimeout: DEFAULT_WEB_TOOL_TIMEOUT_MS,
    defaultFetchMax: DEFAULT_FETCH_MAX_OUTPUT_CHARS,
    maxResults: WEB_SEARCH_MAX_RESULTS,
    maxQueries: WEB_SEARCH_MAX_QUERIES,
    defaults,
  })

  const emptyErr = captureErr(() => parseSearchArgs({ queries: [] }, 5))
  const tooMany1 = captureErr(() => parseSearchArgs({ queries: ['a', 'b'] }, 1))
  const tooMany2 = captureErr(() => parseSearchArgs({ queries: ['a', 'b', 'c'] }, 2))
  const blankErr = captureErr(() => parseSearchArgs({ queries: ['ok', '  '] }, 5))
  const dedup = parseSearchArgs({ queries: ['alpha', 'beta', 'alpha'] }, 5)
  const badCfg = captureErr(() => apply({} as never, { ...defaults, searchMaxResults: 0 }))
  emit(cid, 2, {
    emptyErr,
    tooMany1,
    tooMany2,
    blankErr,
    dedup,
    badCfg,
  })
  console.log(`CASE_PASS|${cid}`)
}

function case2SearchFormatAndMeta(): void {
  const cid = 'case_2_search_format_and_meta'
  const res = {
    content: 'Summary answer',
    sources: [
      { url: 'https://Example.COM/page?a=1', title: 'Ex Title', summary: 'Sum text', publishedAt: '2026-01-01' },
      { url: 'https://sub.example.org:8443/path', snippet: 'Snip text' },
    ],
    truncated: true,
  }
  const emptyRes = { sources: [], truncated: false }
  emit(cid, 1, {
    out: formatSearchOutput(res),
    emptyOut: formatSearchOutput(emptyRes),
  })

  const callView = presentSearchCall({ queries: ['q1', 'q2'] })
  const metaVal = searchMetaFromValue(res)
  const metaOk = searchMetaFromResult(metaVal)
  const metaBad = searchMetaFromResult({ sources: [{ url: 123 }], truncated: false })
  const resOk = presentSearchResult({ queries: ['q1', 'q2'] }, { isError: false, content: [], meta: metaOk } as never)
  const resErr = presentSearchResult({ queries: ['q1'] }, { isError: true, content: [], meta: metaOk } as never)
  emit(cid, 2, {
    callView,
    metaVal,
    metaOk,
    metaBad: metaBad === undefined ? null : metaBad,
    resOk,
    resErr: resErr === undefined ? null : resErr,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3ApplyAndMultiQueryMerge(): Promise<void> {
  const cid = 'case_3_apply_and_multi_query_merge'
  const sections: Array<{ name: string; order: number; text: (a: unknown) => string }> = []
  const registered: Array<{ def: Record<string, unknown>; opts: { when: (a: unknown) => boolean } }> = []
  const ctx = {
    systemPrompt: {
      getSectionOrder: (k: string) => (k === 'TOOL_WEB_SEARCH' ? 40 : 42),
      section: (s: { name: string; order: number; text: (a: unknown) => string }) => { sections.push(s) },
    },
    tools: {
      register: (def: Record<string, unknown>, opts: { when: (a: unknown) => boolean }) => { registered.push({ def, opts }) },
      get: (n: string) => (n === 'web_search' || n === 'web_fetch' ? { name: n } : undefined),
    },
    web: {
      searchReady: (p: string) => p === 'deepseek',
      fetchReady: () => true,
      search: async (req: { query: string; maxResults: number }) => ({
        content: `Ans:${req.query}`,
        sources: [
          { url: 'https://shared.test', title: 'Shared' },
          { url: `https://${req.query}.test`, summary: '  a   b  c  d  e  f  ' },
        ],
        truncated: false,
      }),
      fetch: async (req: { url: string }) => ({ url: req.url, statusCode: 200, body: { kind: 'text', content: 'ok' }, truncated: false }),
    },
  }
  apply(ctx as never, { ...Config({}), searchMaxResults: 2, searchSummaryMaxChars: 8 })
  const searchSec = sections.find(s => s.name === 'tool:web_search')!
  const searchReg = registered.find(r => r.def.name === 'web_search')!
  emit(cid, 1, {
    toolNames: registered.map(r => r.def.name),
    secName: searchSec.name,
    secOrder: searchSec.order,
    secText: searchSec.text({ scope: {}, toolSet: {} }),
    whenTrue: searchReg.opts.when({ modelSelection: { provider: 'deepseek' } }),
    whenFalse: searchReg.opts.when({ modelSelection: { provider: 'other' } }),
  })

  const execFn = searchReg.def.execute as (args: unknown, exec: unknown) => Promise<unknown>
  const merged = await execFn({ queries: ['one', 'two'] }, { signal: new AbortController().signal })
  emit(cid, 2, { merged })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  case1PluginConfigAndValidation()
  case2SearchFormatAndMeta()
  await case3ApplyAndMultiQueryMerge()
  console.log('ALL_SPEC_PASS|3')
}

void main()
