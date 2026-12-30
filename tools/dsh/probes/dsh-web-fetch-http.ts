import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { Context } from '@deepseek-ai/cordis'
import WebRuntime from '@deepseek-ai/dsh-web'
import * as fetchPlugin from '@deepseek-ai/dsh-web-fetch-http'
import { HttpFetchProvider, LOCAL_FETCH_PROVIDER_ID } from '@deepseek-ai/dsh-web-fetch-http'
import type { HttpFetchLimits } from '@deepseek-ai/dsh-web-fetch-http'
import {
  WEB_FETCH_MAX_URL_LENGTH,
  classifyContentType,
  decoderForCharset,
  isSameOrigin,
  parseCharset,
  parseFetchUrl,
  validateFetchUrl,
} from './rc/packages/web/web-fetch-http/src/policy.ts'

function emitTrace(rec: Record<string, unknown>): void {
  process.stdout.write(`TRACE|${JSON.stringify(rec)}\n`)
}

function errCode(fn: () => unknown): string {
  try {
    fn()
    return 'NO_ERROR'
  } catch (err) {
    const e = err as { code?: unknown; name?: unknown }
    if (typeof e?.code === 'string') return e.code
    if (typeof e?.name === 'string') return e.name
    return 'UNKNOWN'
  }
}

function errMsg(fn: () => unknown): string {
  try {
    fn()
    return ''
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

async function asyncErrCode(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn()
    return 'NO_ERROR'
  } catch (err) {
    const e = err as { code?: unknown; name?: unknown }
    if (typeof e?.code === 'string') return e.code
    if (typeof e?.name === 'string') return e.name
    return 'UNKNOWN'
  }
}

async function asyncErrInfo(fn: () => Promise<unknown>): Promise<{ code: string; message: string }> {
  try {
    await fn()
    return { code: 'NO_ERROR', message: '' }
  } catch (err) {
    const e = err as { code?: unknown; message?: unknown }
    return {
      code: typeof e?.code === 'string' ? e.code : 'UNKNOWN',
      message: typeof e?.message === 'string' ? e.message : String(err),
    }
  }
}

async function withServer(
  handler: (req: IncomingMessage, res: ServerResponse, base: string) => void,
  run: (base: string) => Promise<void>,
): Promise<void> {
  let base = ''
  const server: Server = createServer((req, res) => { handler(req, res, base) })
  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve) })
  const { port } = server.address() as AddressInfo
  base = `http://127.0.0.1:${String(port)}`
  try {
    await run(base)
  } finally {
    await new Promise<void>((resolve) => { server.close(() => { resolve() }) })
  }
}

const baseLimits: HttpFetchLimits = {
  maxResponseBytes: 5_000_000,
  maxBodyChars: 100_000,
  timeoutMs: 5_000,
  maxRedirects: 5,
  userAgent: 'probe-agent/1.0',
}

async function case1PolicyRules(): Promise<void> {
  const parsed = parseFetchUrl('HTTPS://Example.COM:443/a/../b?x=1#frag')
  const exactPrefix = 'https://example.com/'
  const exactUrl = `${exactPrefix}${'a'.repeat(WEB_FETCH_MAX_URL_LENGTH - exactPrefix.length)}`
  const exactOk = validateFetchUrl(exactUrl).href === exactUrl

  emitTrace({
    case: 'case_1_policy_rules',
    op: 'case_1_policy_rules',
    step: 1,
    maxUrlLength: WEB_FETCH_MAX_URL_LENGTH,
    parsedOrigin: parsed.origin,
    parsedPathname: parsed.pathname,
    trailingSlashPath: parseFetchUrl('https://example.com/dir/').pathname,
    dotSlashPath: parseFetchUrl('https://example.com/a/./').pathname,
    dotDotSlashPath: parseFetchUrl('https://example.com/a/b/../').pathname,
    parsedSearch: parsed.search,
    parsedHash: parsed.hash,
    parsedPort: parsed.port,
    exactOk,
    overLenCode: errCode(() => validateFetchUrl(`${exactUrl}a`)),
    ftpCode: errCode(() => validateFetchUrl('ftp://example.com/x')),
    badUrlCode: errCode(() => validateFetchUrl('not a url')),
    credCode: errCode(() => validateFetchUrl('https://user:pass@example.com/')),
    sameOriginTrue: isSameOrigin(new URL('https://a.com:443/x'), new URL('https://a.com/y')),
    sameOriginHostFalse: isSameOrigin(new URL('https://a.com/x'), new URL('https://b.com/x')),
    sameOriginSchemeFalse: isSameOrigin(new URL('http://a.com/x'), new URL('https://a.com/x')),
    sameOriginPortFalse: isSameOrigin(new URL('http://a.com:8080/x'), new URL('http://a.com:8081/x')),
  })

  const dDefault = decoderForCharset(undefined)
  const dLatin = decoderForCharset('iso-8859-1')
  const dGbk = decoderForCharset('gb2312')
  const dMalformed = decoderForCharset('gbk, utf-8')

  emitTrace({
    case: 'case_1_policy_rules',
    op: 'case_1_policy_rules',
    step: 2,
    ctHtml: classifyContentType('text/html; charset=utf-8') ?? null,
    ctXhtml: classifyContentType('application/xhtml+xml') ?? null,
    ctText: classifyContentType('text/plain') ?? null,
    ctJson: classifyContentType('application/json') ?? null,
    ctLdJson: classifyContentType('application/ld+json') ?? null,
    ctPng: classifyContentType('image/png') ?? null,
    ctNull: classifyContentType(null) ?? null,
    chUpper: parseCharset('text/html; charset=UTF-8') ?? null,
    chQuoted: parseCharset('text/plain; charset="iso-8859-1"') ?? null,
    chNone: parseCharset('text/plain') ?? null,
    chNull: parseCharset(null) ?? null,
    decDefaultEnc: dDefault.encoding,
    decDefaultFatal: dDefault.fatal,
    decLatinEnc: dLatin.encoding,
    decGbkEnc: dGbk.encoding,
    decMalformedEnc: dMalformed.encoding,
    decMalformedFatal: dMalformed.fatal,
    decBadCode: errCode(() => decoderForCharset('not-a-charset')),
    decBadMsg: errMsg(() => decoderForCharset('not-a-charset')),
    decLegacyCompoundCode: errCode(() => decoderForCharset('gb2312,gbk')),
    decCommaOnlyCode: errCode(() => decoderForCharset(',')),
  })
  process.stdout.write('CASE_PASS|case_1_policy_rules\n')
}

async function case2ProviderFetchAndRedirects(): Promise<void> {
  let seenAgent = ''
  let hitCount = 0

  await withServer((req, res, base) => {
    const path = req.url ?? '/'
    if (path === '/text') {
      seenAgent = String(req.headers['user-agent'] ?? '')
      res.writeHead(200, { 'content-type': 'text/plain' })
      res.end('hello world')
      return
    }
    if (path === '/html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end('<h1>hi</h1>')
      return
    }
    if (path === '/notfound') {
      res.writeHead(404, { 'content-type': 'text/plain' })
      res.end('nope')
      return
    }
    if (path === '/cl-big') {
      res.writeHead(200, { 'content-type': 'text/plain', 'content-length': '999999' })
      res.end('tiny')
      return
    }
    if (path === '/stream') {
      res.writeHead(200, { 'content-type': 'text/plain' })
      res.end('abcdefghij')
      return
    }
    if (path === '/exact') {
      res.writeHead(200, { 'content-type': 'text/plain' })
      res.end('abcd')
      return
    }
    if (path === '/latin1') {
      res.writeHead(200, { 'content-type': 'text/plain; charset=iso-8859-1' })
      res.end(Buffer.from([0x63, 0x61, 0x66, 0xE9]))
      return
    }
    if (path === '/gbk') {
      res.writeHead(200, { 'content-type': 'text/plain; charset=gbk' })
      res.end(Buffer.from([0xD6, 0xD0, 0xCE, 0xC4]))
      return
    }
    if (path === '/malformed-ok') {
      res.writeHead(200, { 'content-type': 'text/html; charset=gbk,utf-8' })
      res.end('<meta charset="UTF-8"><p>你好</p>')
      return
    }
    if (path === '/malformed-bad') {
      res.writeHead(200, { 'content-type': 'text/plain; charset=gbk,utf-8' })
      res.end(Buffer.from([0xE4, 0xB8]))
      return
    }
    if (path === '/malformed-cut') {
      res.writeHead(200, { 'content-type': 'text/plain; charset=gbk,utf-8' })
      res.end('中文')
      return
    }
    if (path === '/utf8-repl') {
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' })
      res.end(Buffer.from([0xE4, 0xB8]))
      return
    }
    if (path === '/png') {
      res.writeHead(200, { 'content-type': 'image/png' })
      res.end('binary')
      return
    }
    if (path === '/no-ct') {
      res.writeHead(200)
      res.end('none')
      return
    }
    if (path === '/bad-charset') {
      res.writeHead(200, { 'content-type': 'text/plain; charset=not-a-charset' })
      res.end('x')
      return
    }
    if (path === '/dir/') {
      res.writeHead(302, { location: 'sub' })
      res.end()
      return
    }
    if (path === '/dir/sub') {
      res.writeHead(200, { 'content-type': 'text/plain' })
      res.end('in-dir')
      return
    }
    if (path === '/r1') {
      res.writeHead(302, { location: `${base}/r2` })
      res.end()
      return
    }
    if (path === '/r2') {
      res.writeHead(302, { location: 'final' })
      res.end()
      return
    }
    if (path === '/final') {
      res.writeHead(200, { 'content-type': 'text/plain' })
      res.end('arrived')
      return
    }
    if (path === '/cross') {
      res.writeHead(302, { location: 'http://other.example/next' })
      res.end()
      return
    }
    if (path === '/noloc') {
      res.writeHead(302)
      res.end()
      return
    }
    if (path === '/cred-redir') {
      const target = new URL(`${base}/final`)
      res.writeHead(302, { location: `http://u:p@${target.host}/final` })
      res.end()
      return
    }
    if (path === '/hop-loop') {
      hitCount += 1
      res.writeHead(302, { location: hitCount === 2 ? 'http://other.example/z' : '/hop-loop' })
      res.end()
      return
    }
    res.writeHead(404, { 'content-type': 'text/plain' })
    res.end('missing')
  }, async (base) => {
    const prov = new HttpFetchProvider(baseLimits)
    const rText = await prov.fetch({ url: `${base}/text` })
    const rHtml = await prov.fetch({ url: `${base}/html` })
    const r404 = await prov.fetch({ url: `${base}/notfound` })
    const clBig = await asyncErrCode(() => new HttpFetchProvider({ ...baseLimits, maxResponseBytes: 10 }).fetch({ url: `${base}/cl-big` }))
    const rStream = await new HttpFetchProvider({ ...baseLimits, maxResponseBytes: 4 }).fetch({ url: `${base}/stream` })
    const rExact = await new HttpFetchProvider({ ...baseLimits, maxResponseBytes: 4 }).fetch({ url: `${base}/exact` })
    const rChars = await new HttpFetchProvider({ ...baseLimits, maxBodyChars: 3 }).fetch({ url: `${base}/stream` })
    const rLatin = await prov.fetch({ url: `${base}/latin1` })
    const rGbk = await prov.fetch({ url: `${base}/gbk` })
    const rMOk = await prov.fetch({ url: `${base}/malformed-ok` })
    const mBadEof = await asyncErrInfo(() => new HttpFetchProvider({ ...baseLimits, maxResponseBytes: 2 }).fetch({ url: `${base}/malformed-bad` }))
    const rMCut = await new HttpFetchProvider({ ...baseLimits, maxResponseBytes: 5 }).fetch({ url: `${base}/malformed-cut` })
    const rRepl = await prov.fetch({ url: `${base}/utf8-repl` })
    const pngCode = await asyncErrCode(() => prov.fetch({ url: `${base}/png` }))
    const noCtCode = await asyncErrCode(() => prov.fetch({ url: `${base}/no-ct` }))
    const badChCode = await asyncErrCode(() => prov.fetch({ url: `${base}/bad-charset` }))
    const ac = new AbortController()
    ac.abort()
    const preAbortCode = await asyncErrCode(() => prov.fetch({ url: `${base}/text` }, ac.signal))

    emitTrace({
      case: 'case_2_provider_fetch_and_redirects',
      op: 'case_2_provider_fetch_and_redirects',
      step: 1,
      id: prov.id,
      localId: LOCAL_FETCH_PROVIDER_ID,
      available: prov.available(),
      descLangCount: Object.keys(prov.description).length,
      seenAgent,
      textKind: rText.body.kind,
      textContent: rText.body.content,
      textStatus: rText.statusCode,
      textTruncated: rText.truncated,
      htmlKind: rHtml.body.kind,
      htmlContent: rHtml.body.content,
      status404: r404.statusCode,
      content404: r404.body.content,
      clBigCode: clBig,
      streamContent: rStream.body.content,
      streamTruncated: rStream.truncated,
      exactContent: rExact.body.content,
      exactTruncated: rExact.truncated,
      charsContent: rChars.body.content,
      charsTruncated: rChars.truncated,
      latinContent: rLatin.body.content,
      gbkContent: rGbk.body.content,
      malformedOkContent: rMOk.body.content,
      malformedBadEofCode: mBadEof.code,
      malformedBadEofMsg: mBadEof.message,
      malformedCutContent: rMCut.body.content,
      malformedCutTruncated: rMCut.truncated,
      utf8ReplCodepoint: rRepl.body.content.codePointAt(0) ?? 0,
      pngCode,
      noCtCode,
      badChCode,
      preAbortCode,
    })

    const rRedir = await prov.fetch({ url: `${base}/r1` })
    const rDirRedir = await prov.fetch({ url: `${base}/dir/` })
    const crossCode = await asyncErrCode(() => prov.fetch({ url: `${base}/cross` }))
    const noLoc = await asyncErrInfo(() => prov.fetch({ url: `${base}/noloc` }))
    const credRedirCode = await asyncErrCode(() => prov.fetch({ url: `${base}/cred-redir` }))
    const overHop = await asyncErrInfo(() => new HttpFetchProvider({ ...baseLimits, maxRedirects: 1 }).fetch({ url: `${base}/hop-loop` }))
    const zeroDirect = await new HttpFetchProvider({ ...baseLimits, maxRedirects: 0 }).fetch({ url: `${base}/text` })
    const zeroRedirCode = await asyncErrCode(() => new HttpFetchProvider({ ...baseLimits, maxRedirects: 0 }).fetch({ url: `${base}/r1` }))

    emitTrace({
      case: 'case_2_provider_fetch_and_redirects',
      op: 'case_2_provider_fetch_and_redirects',
      step: 2,
      redirPath: new URL(rRedir.url).pathname,
      redirContent: rRedir.body.content,
      dirRedirPath: new URL(rDirRedir.url).pathname,
      dirRedirContent: rDirRedir.body.content,
      crossCode,
      noLocCode: noLoc.code,
      noLocHas302: noLoc.message.includes('HTTP 302'),
      credRedirCode,
      overHopCode: overHop.code,
      overHopExceeded: overHop.message.includes('exceeded the maximum of 1 redirects'),
      hitCount,
      zeroDirectContent: zeroDirect.body.content,
      zeroRedirCode,
    })
  })
  process.stdout.write('CASE_PASS|case_2_provider_fetch_and_redirects\n')
}

async function case3PluginConfigAndApply(): Promise<void> {
  const defaults = fetchPlugin.Config({})
  const hasDefaultExport = 'default' in fetchPlugin

  const ctx0 = new Context()
  await ctx0.plugin(WebRuntime)
  const zeroRespCode = errCode(() => fetchPlugin.apply(ctx0, { ...defaults, maxResponseBytes: 0 }))
  const zeroTimeoutCode = errCode(() => fetchPlugin.apply(ctx0, { ...defaults, timeoutMs: 0 }))
  const bigTimeoutMsg = errMsg(() => fetchPlugin.apply(ctx0, { ...defaults, timeoutMs: 2_147_483_648 }))
  const fracRedirMsg = errMsg(() => fetchPlugin.apply(ctx0, { ...defaults, maxRedirects: 1.5 }))
  const negRedirMsg = errMsg(() => fetchPlugin.apply(ctx0, { ...defaults, maxRedirects: -1 }))

  emitTrace({
    case: 'case_3_plugin_config_and_apply',
    op: 'case_3_plugin_config_and_apply',
    step: 1,
    pluginName: fetchPlugin.name,
    inject: fetchPlugin.inject,
    defaultUserAgent: fetchPlugin.DEFAULT_USER_AGENT,
    hasDefaultExport,
    defMaxBytes: defaults.maxResponseBytes,
    defMaxChars: defaults.maxBodyChars,
    defTimeoutMs: defaults.timeoutMs,
    defMaxRedirects: defaults.maxRedirects,
    defUserAgent: defaults.userAgent,
    zeroRespRejected: zeroRespCode !== 'NO_ERROR',
    zeroTimeoutRejected: zeroTimeoutCode !== 'NO_ERROR',
    bigTimeoutHasLimit: bigTimeoutMsg.includes('2147483647'),
    fracRedirHasInt: fracRedirMsg.includes('non-negative integer'),
    negRedirHasInt: negRedirMsg.includes('non-negative integer'),
  })

  await withServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/plain' })
    res.end('via-plugin')
  }, async (base) => {
    const ctx = new Context()
    await ctx.plugin(WebRuntime)
    fetchPlugin.apply(ctx, { ...defaults, maxRedirects: 0 })
    const listed = ctx.web.listProviders().fetch.map((p) => p.id)
    const fetched = await ctx.web.fetch({ url: `${base}/ok` })
    emitTrace({
      case: 'case_3_plugin_config_and_apply',
      op: 'case_3_plugin_config_and_apply',
      step: 2,
      listedFetchIds: listed,
      fetchedKind: fetched.body.kind,
      fetchedContent: fetched.body.content,
      fetchedStatus: fetched.statusCode,
    })
  })
  process.stdout.write('CASE_PASS|case_3_plugin_config_and_apply\n')
}

async function main(): Promise<void> {
  await case1PolicyRules()
  await case2ProviderFetchAndRedirects()
  await case3PluginConfigAndApply()
  process.stdout.write('ALL_SPEC_PASS|3\n')
}

main().catch((err) => {
  process.stderr.write(`${err instanceof Error ? err.stack ?? err.message : String(err)}\n`)
  process.exit(1)
})
