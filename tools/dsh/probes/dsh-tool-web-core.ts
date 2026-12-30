// Behavioral trace probe for PLAN-189 (`@deepseek-ai/dsh-tool-web` Slice 1/2: `trust.ts` + `fetch.ts`).
import { EXTERNAL_WEB_CONTENT_NOTICE } from './rc/packages/web/tool-web/src/trust.ts'
import {
  applyWebFetchTool,
  fetchMetaFromResult,
  fetchMetaFromValue,
  formatFetchOutput,
  parseFetchArgs,
  presentFetchCall,
  presentFetchResult,
} from './rc/packages/web/tool-web/src/fetch.ts'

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

function case1TrustArgsAndPresentation(): void {
  const cid = 'case_1_trust_args_and_presentation'
  const ok = parseFetchArgs({ url: 'https://example.com' })
  const blankErr = captureErr(() => parseFetchArgs({ url: '   ' }))
  const callView = presentFetchCall({ url: 'https://example.com/a' })
  emit(cid, 1, {
    notice: EXTERNAL_WEB_CONTENT_NOTICE,
    ok,
    blankErr,
    callView,
  })

  const metaBadNull = fetchMetaFromResult(null)
  const metaBadArr = fetchMetaFromResult([])
  const metaBadType = fetchMetaFromResult({ url: 'https://x', statusCode: '200', truncated: false })
  const metaOk = fetchMetaFromResult({ url: 'https://x', statusCode: 200, truncated: false })
  const resErr = presentFetchResult({ url: 'https://x' }, { isError: true, content: [], meta: metaOk } as never)
  const resOk = presentFetchResult({ url: 'https://x' }, { isError: false, content: [], meta: metaOk } as never)
  emit(cid, 2, {
    metaBadNull: metaBadNull === undefined ? null : metaBadNull,
    metaBadArr: metaBadArr === undefined ? null : metaBadArr,
    metaBadType: metaBadType === undefined ? null : metaBadType,
    metaOk,
    resErr: resErr === undefined ? null : resErr,
    resOk,
  })
  console.log(`CASE_PASS|${cid}`)
}

function case2HtmlConversionAndTruncation(): void {
  const cid = 'case_2_html_conversion_and_truncation'
  const html = '<h1>Title</h1><p>Hello <strong>world</strong> and <a href="https://a.test">link</a></p><script>alert(1)</script><div aria-hidden="true">hidden</div><span style="display: none !important">gone</span>'
  const resHtml = {
    url: 'https://example.com',
    statusCode: 200,
    body: { kind: 'html' as const, content: html },
    truncated: false,
  }
  const mdOut = formatFetchOutput(resHtml, 2000)
  const metaHtml = fetchMetaFromValue(resHtml, 2000)
  emit(cid, 1, { mdOut, metaHtml })

  const deepHtml = '<div>'.repeat(513) + 'x' + '</div>'.repeat(513)
  const deepRes = {
    url: 'https://deep.test',
    statusCode: 200,
    body: { kind: 'html' as const, content: deepHtml },
    truncated: false,
  }
  const deepOut = formatFetchOutput(deepRes, 10000)
  const textRes = {
    url: 'https://text.test',
    statusCode: 201,
    body: { kind: 'text' as const, content: 'A'.repeat(200) },
    truncated: false,
  }
  const textTrunc = formatFetchOutput(textRes, 150)
  const textMeta = fetchMetaFromValue(textRes, 150)
  emit(cid, 2, {
    deepOut,
    textTruncLen: textTrunc.length,
    textMeta,
    textTruncHasFooter: textTrunc.includes('(Content truncated. Fetch a more specific URL or section for the full text.)'),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3TableAndApplyRegistration(): Promise<void> {
  const cid = 'case_3_table_and_apply_registration'
  const tbl = '<table><thead><tr><th align="left">Col</th><th align="right">Num</th></tr></thead><tbody><tr><td>a|b</td><td>1</td></tr></tbody></table>'
  const tblRes = {
    url: 'https://tbl.test',
    statusCode: 200,
    body: { kind: 'html' as const, content: tbl },
    truncated: false,
  }
  emit(cid, 1, { tblOut: formatFetchOutput(tblRes, 2000) })

  const sections: Array<{ name: string; order: number; text: (ctx: unknown) => string }> = []
  const registered: Array<{ def: Record<string, unknown>; opts: { when: (a: unknown) => boolean } }> = []
  const ctx = {
    systemPrompt: {
      getSectionOrder: () => 42,
      section: (s: { name: string; order: number; text: (ctx: unknown) => string }) => { sections.push(s) },
    },
    tools: {
      register: (def: Record<string, unknown>, opts: { when: (a: unknown) => boolean }) => { registered.push({ def, opts }) },
      get: (name: string) => (name === 'web_fetch' ? { name } : undefined),
    },
    web: {
      fetchReady: (provider: string) => provider === 'deepseek',
      fetch: async (req: { url: string }) => ({
        url: req.url,
        statusCode: 200,
        body: { kind: 'text', content: 'ok' },
        truncated: false,
      }),
    },
  }
  applyWebFetchTool(ctx as never, 15000, 5000)
  const toolDef = registered[0]?.def
  const whenTrue = registered[0]?.opts.when({ modelSelection: { provider: 'deepseek' } })
  const whenFalse = registered[0]?.opts.when({ modelSelection: { provider: 'other' } })
  const secText = sections[0]?.text({ scope: {}, toolSet: {} })
  emit(cid, 2, {
    secName: sections[0]?.name,
    secOrder: sections[0]?.order,
    secText,
    toolName: toolDef?.name,
    timeoutMs: toolDef?.timeoutMs,
    whenTrue,
    whenFalse,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  case1TrustArgsAndPresentation()
  case2HtmlConversionAndTruncation()
  await case3TableAndApplyRegistration()
  console.log('ALL_SPEC_PASS|3')
}

void main()
