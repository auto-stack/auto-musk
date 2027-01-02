// Dual-side differential probe for `@deepseek-ai/dsh-client-connection` Batch 1 (PLAN-230).
import { createHmac } from 'node:crypto'
import { z } from './rc/packages/client/connection/node_modules/zod/index.js'
import { Context } from './rc/vendor/cordis/src/index.ts'
import { API_PATH } from './rc/packages/client/connection/src/api-path.ts'
import { CONNECT_PATH } from './rc/packages/client/connection/src/connect-protocol.ts'
import { isLoopbackHostname } from './rc/packages/client/connection/src/loopback-hostname.ts'
import { RpcId, transportError } from './rc/packages/client/connection/src/rpc.ts'
import { resolveConnectionConfig } from './rc/packages/client/connection/src/recovery-config.ts'
import {
  clientRequestSchema,
  rpcErrorSchema,
  rpcIdSchema,
  rpcMessageSchema,
  rpcResultSchema,
  serverResponseSchema,
} from './rc/packages/client/connection/src/rpc-schema.ts'
import { Peer } from './rc/packages/client/connection/src/peer.ts'
import {
  assertTrustedAuthority,
  isRemoteAuthority,
  isTrustedApiRequest,
} from './rc/packages/client/connection/src/api-request-trust.ts'
import { BrowserAuth } from './rc/packages/client/connection/src/browser-auth.ts'

function emit(caseId: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...payload })}`)
}

function throwsOk(fn: () => unknown): boolean {
  try {
    fn()
    return false
  } catch {
    return true
  }
}

function safeParseOk(schema: any, value: unknown): boolean {
  return schema.safeParse(value).success === true
}

function makeRes(): { res: any; state: { status: number; setCookie: string; location: string; body: string | null } } {
  const state = { status: 0, setCookie: '', location: '', body: null as string | null }
  return {
    res: {
      writeHead(status: number, headers?: Record<string, string>) {
        state.status = status
        if (headers !== undefined) {
          state.setCookie = headers['set-cookie'] ?? ''
          state.location = headers['location'] ?? ''
        }
      },
      end(body?: string) {
        state.body = body === undefined ? null : body
      },
    },
    state,
  }
}

function case1(): void {
  const id = 'case_1_protocol_loopback_recovery'
  const lbTrue = ['localhost', '[::1]', '127.0.0.1', '127.8.9.10', '127.255.255.255'].map(isLoopbackHostname)
  const lbFalse = ['remote.localhost', '::1', '128.0.0.1', '127.0.0', '127.0.0.256', '127.0.0.-1'].map(isLoopbackHostname)
  const defaults = resolveConnectionConfig()
  const frac = resolveConnectionConfig({ backoffFactor: 1.5 }).backoffFactor
  const badConfigs = [
    { backoffBaseMs: 0 },
    { backoffFactor: 0.5 },
    { backoffFactor: Infinity },
    { backoffFactor: NaN },
    { backoffMaxMs: -1 },
    { generationReadyWarnMs: NaN },
    { generationReadyTimeoutMs: 2_147_483_648 },
    { generationReadyTimeoutMs: '15000' },
  ].map((c) => throwsOk(() => resolveConnectionConfig(c)))
  const teErr = transportError(new Error('wire down'))
  const teRaw = transportError('raw')
  emit(id, 1, 'protocol_loopback_recovery', {
    apiPath: API_PATH,
    connectPath: CONNECT_PATH,
    rpcIdVal: RpcId('abc'),
    lbTrue,
    lbFalse,
    defaults,
    frac,
    badConfigs,
    teErrCode: teErr.ok ? '' : teErr.error.code,
    teErrMsg: teErr.ok ? '' : teErr.error.message,
    teRawMsg: teRaw.ok ? '' : teRaw.error.message,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_rpc_schema_and_peer'
  const idOk = rpcIdSchema.parse('') === ''
  const idBad = throwsOk(() => rpcIdSchema.parse(42))
  const errOk = safeParseOk(rpcErrorSchema, { code: 'dom', message: 'failed', details: { id: 'x' } })
  const errBadCode = !safeParseOk(rpcErrorSchema, { code: 1, message: 'failed', details: {} })
  const errBadArr = !safeParseOk(rpcErrorSchema, { code: 'failed', message: 'failed', details: [] })
  const rs = rpcResultSchema(z.object({ n: z.number() }))
  const rsOkVal = safeParseOk(rs, { ok: true, value: { n: 1 } })
  const rsOkErr = !safeParseOk(rs, { ok: true, error: {} })
  const rsFail = safeParseOk(rs, { ok: false, error: { code: 'f', message: 'm', details: {} } })
  const reqOk = safeParseOk(clientRequestSchema, { type: 'client-request', rpcId: 'r1', method: 'settings/describe', payload: { args: {} } })
  const resOk = safeParseOk(serverResponseSchema, { type: 'server-response', rpcId: 'r1', result: { ok: true } })
  const resBad = !safeParseOk(serverResponseSchema, { type: 'server-response', rpcId: 'r1', result: {} })
  const msgBad = !safeParseOk(rpcMessageSchema, { type: 'other', rpcId: 'x' })
  const msgOk = safeParseOk(rpcMessageSchema, { type: 'client-request', rpcId: 'r1', method: 'm', payload: null })

  const root = new Context()
  const p = new Peer(root, { principal: { kind: 'owner' } as any })
  const pNone = new Peer(root, { principal: { kind: 'api', id: 'k' } as any, interactions: 'none' })
  const beforeAbort = p.signal.aborted
  await p.dispose()
  const afterAbort = p.signal.aborted
  const reasonMsg = (p.signal.reason as Error)?.message ?? ''
  const expectedReason = `Peer ${p.id} was disposed`

  emit(id, 1, 'rpc_schema_and_peer', {
    idOk,
    idBad,
    errOk,
    errBadCode,
    errBadArr,
    rsOkVal,
    rsOkErr,
    rsFail,
    reqOk,
    resOk,
    resBad,
    msgBad,
    msgOk,
    pInter: p.interactions,
    pNoneInter: pNone.interactions,
    beforeAbort,
    afterAbort,
    reasonMatches: reasonMsg === expectedReason,
    pIdNonEmpty: p.id.length > 0,
  })
  console.log(`CASE_PASS|${id}`)
}

function case3(): void {
  const id = 'case_3_api_request_trust'
  const assertGood = ['harness.internal', 'harness.internal:3080', 'HARNESS.internal:80', '10.0.0.9', '[::1]:3080'].map(
    (e) => !throwsOk(() => assertTrustedAuthority(e)),
  )
  const assertBad = [
    'harness.internal/path',
    'user@harness.internal',
    'harness.internal:3080 ',
    ' harness.internal',
    'harness.internal:',
    '[::1]:',
    'harness.internal:0080',
    '0x7f.0.0.1',
    '[0:0:0:0:0:0:0:1]',
    '',
  ].map((e) => throwsOk(() => assertTrustedAuthority(e)))

  const remoteFlags = ['harness.internal', '127.0.0.1', 'localhost:3080', '[::1]:3080'].map(isRemoteAuthority)
  const checks = [
    isTrustedApiRequest({ headers: { host: '127.0.0.1:3080' } }, []),
    isTrustedApiRequest({ headers: { host: '192.168.1.5:3080' } }, ['192.168.1.5']),
    isTrustedApiRequest({ headers: { host: '192.168.1.5:3080' } }, []),
    isTrustedApiRequest({ headers: { host: '10.1.2.3:9999' } }, [], '10.1.2.3'),
    isTrustedApiRequest({ headers: { host: '[::ffff:a01:203]:3080' } }, [], '::ffff:10.1.2.3'),
    isTrustedApiRequest({ headers: { host: '[fe80::1]:3080' } }, [], 'fe80::1%lo'),
    isTrustedApiRequest({ headers: { host: '[fd00::1]:3080' } }, [], 'fe80::1%lo'),
    isTrustedApiRequest({ headers: { host: 'evil.example:3080', origin: 'http://evil.example:3080', 'sec-fetch-site': 'same-origin' } }, []),
    isTrustedApiRequest({ headers: { host: 'harness.internal:443', origin: 'https://harness.internal' } }, ['harness.internal']),
    isTrustedApiRequest({ headers: { host: 'harness.internal:80', origin: 'https://harness.internal' } }, ['harness.internal']),
    isTrustedApiRequest({ headers: { host: 'harness.internal', origin: 'ftp://harness.internal' } }, ['harness.internal']),
    isTrustedApiRequest({ headers: { host: '127.0.0.1:3080', 'sec-fetch-site': 'cross-site' } }, []),
    isTrustedApiRequest({ headers: { host: '127.0.0.1:3080', origin: 'null' } }, []),
    isTrustedApiRequest({ headers: { host: 'harness.internal:9999', origin: 'http://harness.internal:9999' } }, ['harness.internal:3080 ']),
    isTrustedApiRequest({ headers: { host: 'harness.internal:3080', origin: 'http://harness.internal:3080' } }, ['harness.internal:3080 ']),
    isTrustedApiRequest({ headers: new Headers({ host: '127.0.0.1:3080' }) }, []),
    isTrustedApiRequest({ headers: { host: '127.0.0.999', 'sec-fetch-site': 'same-origin' } }, []),
  ]
  emit(id, 1, 'api_request_trust', { assertGood, assertBad, remoteFlags, checks })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_browser_auth_crypto_and_cookies'
  const origNow = Date.now
  const fixedNow = 1787529600000 // 2026-08-24T00:00:00.000Z
  Date.now = () => fixedNow
  try {
    // Fixed 32-byte signing secret matching deterministic probe vector.
    const fixedSecret = Buffer.alloc(32, 0x42).toString('base64url')
    let rec: any = { kind: 'grant', payload: { version: 1, secret: fixedSecret } }
    const store = {
      async modifyRecord(_key: string, fn: (cur: any) => Promise<any>) {
        const next = await fn(rec)
        if (next !== undefined) rec = next
        return rec
      },
    }
    const owner = {}
    const auth = await BrowserAuth.create(owner, store as any, 30)
    const authority = '127.0.0.1:3080'
    const launchUrl = auth.authenticatedUrl(`http://${authority}/tools/dsh/?foo=1`)
    const parsedLaunch = new URL(launchUrl)
    const token = parsedLaunch.searchParams.get('token')!

    const rLogin = makeRes()
    const okLogin = auth.authorizeIndex({ method: 'GET', url: `/?token=${token}`, headers: { host: authority } }, rLogin.res, false)
    const cookiePair = rLogin.state.setCookie.split(';', 1)[0]!
    const cookieAttrs = rLogin.state.setCookie.slice(cookiePair.length + 2)
    const cookieName = cookiePair.slice(0, cookiePair.indexOf('='))
    const cookieVal = cookiePair.slice(cookiePair.indexOf('=') + 1)

    const authGood = auth.isAuthenticated({ headers: { host: authority, cookie: cookiePair } }, false)
    const authWrongHost = auth.isAuthenticated({ headers: { host: 'localhost:3080', cookie: cookiePair } }, false)
    const authWrongPort = auth.isAuthenticated({ headers: { host: '127.0.0.1:3081', cookie: cookiePair } }, false)
    const authWrongTls = auth.isAuthenticated({ headers: { host: authority, cookie: cookiePair } }, true)
    const authTampered = auth.isAuthenticated({ headers: { host: authority, cookie: `${cookieName}=${cookieVal.slice(0, -1)}!` } }, false)

    // HEAD unauthorized yields undefined body (null in our harness)
    const rHead = makeRes()
    auth.authorizeIndex({ method: 'HEAD', url: `/?token=${token}`, headers: { host: authority } }, rHead.res, false)

    // Stale token with valid cookie -> 303 without set-cookie
    const rStale = makeRes()
    auth.authorizeIndex({ method: 'GET', url: '/?token=stale', headers: { host: authority, cookie: cookiePair } }, rStale.res, false)

    // API connect with invalid interactions -> 400 before publish
    let pubBadCalled = false
    const rBadInt = makeRes()
    auth.authorizeConnect({ method: 'GET', url: `/connect?token=${token}&interactions=bad`, headers: { host: authority } }, rBadInt.res, false, () => {
      pubBadCalled = true
      return 'op' as any
    })

    // API connect valid -> 302 v2 cookie (using full absolute URL matching upstream spec)
    const seenInter: string[] = []
    const rConn = makeRes()
    auth.authorizeConnect({ method: 'GET', url: auth.authenticatedUrl(`http://${authority}/connect`) + '&interactions=answer', headers: { host: authority } }, rConn.res, false, (inter) => {
      seenInter.push(inter)
      return 'api-op-1' as any
    })
    const apiPair = rConn.state.setCookie.split(';', 1)[0]!
    const apiId = auth.authenticateApi({ headers: { host: authority, cookie: apiPair } }, false)
    const apiAsBrowser = auth.isAuthenticated({ headers: { host: authority, cookie: apiPair } }, false)
    const browserAsApi = auth.authenticateApi({ headers: { host: authority, cookie: cookiePair } }, false)

    // Cross-check exact cookie payload and HMAC against node:crypto directly
    const apiBody = apiPair.slice(apiPair.indexOf('=') + 1).split('.')[1]!
    const expectedApiSig = createHmac('sha256', Buffer.from(fixedSecret, 'base64url')).update(apiBody).digest('base64url')
    const actualApiSig = apiPair.slice(apiPair.indexOf('=') + 1).split('.')[2]!

    // Fail-loud invalid record checks
    const badStore = { async modifyRecord() { return { kind: 'api-key', key: 'x' } } }
    let badFmt = false
    try { await BrowserAuth.create({}, badStore as any, 30) } catch (e: any) { badFmt = /unsupported format/.test(e.message) }
    let badRange = false
    try { await BrowserAuth.create({}, store as any, Number.MAX_SAFE_INTEGER) } catch (e: any) { badRange = /safe timestamp range/.test(e.message) }

    emit(id, 1, 'browser_auth', {
      launchOrigin: parsedLaunch.origin,
      launchPath: parsedLaunch.pathname,
      launchFoo: parsedLaunch.searchParams.get('foo'),
      okLogin,
      loginStatus: rLogin.state.status,
      loginLocation: rLogin.state.location,
      cookieName,
      cookieVal,
      cookieAttrs,
      authGood,
      authWrongHost,
      authWrongPort,
      authWrongTls,
      authTampered,
      headStatus: rHead.state.status,
      headBody: rHead.state.body,
      staleStatus: rStale.state.status,
      staleSetCookie: rStale.state.setCookie,
      badIntStatus: rBadInt.state.status,
      pubBadCalled,
      connStatus: rConn.state.status,
      connLocation: rConn.state.location,
      seenInter,
      apiSigOk: expectedApiSig === actualApiSig,
      apiId,
      apiAsBrowser,
      browserAsApiUndefined: browserAsApi === undefined,
      badFmt,
      badRange,
    })
  } finally {
    Date.now = origNow
  }
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  case1()
  await case2()
  case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
