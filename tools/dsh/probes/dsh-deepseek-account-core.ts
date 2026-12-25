import { Context } from './rc/vendor/cordis/src/index.ts'
import { LlmError } from './rc/packages/llm/llm/src/index.ts'
import {
  desktopClientHeaders,
  mergePlatformCookies,
  platformClientHeaders,
  platformWireLocale,
} from './rc/packages/credentials/deepseek-account/src/client-metadata.ts'
import {
  AccountUnauthorizedError,
  PlatformAuthError,
  browserUrl,
  exchange,
  initialization,
  loginOrigin,
  platformHeaders,
  platformOrigin,
  requestPlatform,
} from './rc/packages/credentials/deepseek-account/src/protocol.ts'
import { profile, readAccountDetail } from './rc/packages/credentials/deepseek-account/src/details.ts'
import {
  readNotificationContent,
  readNotifications,
  sendNotificationEvent,
} from './rc/packages/credentials/deepseek-account/src/notifications.ts'
import {
  installAccountTaskCancellation,
  isRunningAccountTask,
} from './rc/packages/credentials/deepseek-account/src/account-tasks.ts'
import { revokeAccount } from './rc/packages/credentials/deepseek-account/src/logout.ts'
import type { AccountNotificationId } from './rc/packages/credentials/deepseek-account/src/types.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function errInfo(fn: () => unknown): { msg: string; code: string } {
  try {
    fn()
    return { msg: '', code: '' }
  } catch (e: unknown) {
    return {
      msg: e instanceof Error ? e.message : String(e),
      code: e instanceof PlatformAuthError ? e.code : '',
    }
  }
}

async function asyncErrInfo(fn: () => Promise<unknown>): Promise<{ msg: string; code: string; isUnauth: boolean }> {
  try {
    await fn()
    return { msg: '', code: '', isUnauth: false }
  } catch (e: unknown) {
    return {
      msg: e instanceof Error ? e.message : String(e),
      code: e instanceof PlatformAuthError ? e.code : '',
      isUnauth: e instanceof AccountUnauthorizedError,
    }
  }
}

function jsonResp(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json' } })
}

async function case1(): Promise<void> {
  const id = 'case_1_metadata_origins_and_headers'
  const merged = mergePlatformCookies('a=1; B=2; badpair; =empty; c=3', 'a=9; b=4; d=5=6')
  const meta = { version: '1.2.3', locale: 'zh-TW', timezoneOffsetSeconds: 28800 }
  emit(id, 1, 'client_metadata_and_cookies', {
    merged,
    desk_null: desktopClientHeaders(null),
    desk_win: desktopClientHeaders('win32'),
    desk_mac: desktopClientHeaders('darwin'),
    locales: ['zh-CN', 'zh_TW', 'ZH-HK', 'en-US', 'fr'].map(l => platformWireLocale(l)),
    web_headers: platformClientHeaders(null, meta),
    win_headers: platformClientHeaders('win32', { version: '2.0.0', locale: 'en-US', timezoneOffsetSeconds: -18000 }),
  })

  const origOk = platformOrigin('https://PLATFORM.example.com:443/', false, 'platformOrigin')
  const origLoop = platformOrigin('http://127.0.0.1:3000/', true, 'harnessOrigin')
  const origLoopDenied = errInfo(() => platformOrigin('http://127.0.0.1:3000/', false, 'platformOrigin')).msg
  const origRemoteHttp = errInfo(() => platformOrigin('http://example.com/', true, 'platformOrigin')).msg
  const origPath = errInfo(() => platformOrigin('https://example.com/api', false, 'platformOrigin')).msg

  const buOk = browserUrl('https://platform.example.com/auth?a=1', 'https://platform.example.com', '/auth', false)
  const buRewrite = browserUrl('https://other.example.com/auth?a=1', 'http://127.0.0.1:3000', '/auth', true)
  const buBad = errInfo(() => browserUrl('https://evil.example.com/auth', 'https://platform.example.com', '/auth', false)).code

  const loOk = loginOrigin('http://127.0.0.1:8080/')
  const lo80 = loginOrigin('HTTP://LOCALHOST:80')
  const loBad0 = errInfo(() => loginOrigin('http://127.0.0.1:0')).code
  const loBadHttps = errInfo(() => loginOrigin('https://127.0.0.1:8080')).code

  const hdrOk = platformHeaders({ 'X-B': ' two ', 'x-a': 'one' })
  const hdrReserved = errInfo(() => platformHeaders({ Authorization: 'Bearer x' })).msg
  const hdrDup = errInfo(() => platformHeaders({ 'x-a': '1', 'X-A': '2' })).msg
  const hdrInv = errInfo(() => platformHeaders({ 'bad name': '1' })).msg

  emit(id, 2, 'origins_browser_url_and_headers', {
    orig_ok: origOk,
    orig_loop: origLoop,
    orig_loop_denied: origLoopDenied,
    orig_remote_http: origRemoteHttp,
    orig_path: origPath,
    bu_ok: buOk,
    bu_rewrite: buRewrite,
    bu_bad: buBad,
    lo_ok: loOk,
    lo_80: lo80,
    lo_bad0: loBad0,
    lo_bad_https: loBadHttps,
    hdr_ok: hdrOk,
    hdr_reserved: hdrReserved,
    hdr_dup: hdrDup,
    hdr_inv: hdrInv,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_protocol_requests_errors_and_limits'
  const origFetch = globalThis.fetch
  const ac = new AbortController()
  let lastUrl = ''
  try {
    globalThis.fetch = (async (url: string | URL) => {
      lastUrl = String(url)
      return jsonResp({ code: 0, data: { biz_code: 0, biz_data: { hello: 'world' } } })
    }) as typeof fetch
    const okData = await requestPlatform('https://p.example', 'init', { x: 1 }, ac.signal, { 'x-env': 't' })

    globalThis.fetch = (async () => { throw new TypeError('down') }) as typeof fetch
    const eThrow = await asyncErrInfo(() => requestPlatform('https://p.example', 'init', {}, ac.signal, {}))

    globalThis.fetch = (async () => new Response('no', { status: 401 })) as typeof fetch
    const e401NoTok = await asyncErrInfo(() => requestPlatform('https://p.example', 'init', {}, ac.signal, {}))

    globalThis.fetch = (async () => new Response('bad', { status: 500 })) as typeof fetch
    const e500 = await asyncErrInfo(() => requestPlatform('https://p.example', 'init', {}, ac.signal, {}))

    emit(id, 1, 'request_platform_ok_and_transport_errors', {
      last_url: lastUrl,
      ok_data: okData,
      throw_code: eThrow.code,
      http401_no_tok_code: e401NoTok.code,
      http500_code: e500.code,
    })

    let limitCancelled = false
    globalThis.fetch = (async () => new Response(new ReadableStream({
      start(ctrl) {
        ctrl.enqueue(new Uint8Array(65537))
      },
      cancel() { limitCancelled = true },
    }), { status: 200 })) as typeof fetch
    const eLimit = await asyncErrInfo(() => requestPlatform('https://p.example', 'init', {}, ac.signal, {}))

    globalThis.fetch = (async () => jsonResp({ code: 0, data: { biz_code: 42, biz_data: {} } })) as typeof fetch
    const eBiz = await asyncErrInfo(() => requestPlatform('https://p.example', 'init', {}, ac.signal, {}))

    globalThis.fetch = (async () => new Response('{bad', { status: 200 })) as typeof fetch
    const eJson = await asyncErrInfo(() => requestPlatform('https://p.example', 'init', {}, ac.signal, {}))

    const initOk = initialization.safeParse({ authorize_url: 'https://p.example/a', authorize_id: 'aid', expires_in: 60 }).success
    const initBad = initialization.safeParse({ authorize_url: 'not-a-url', authorize_id: '', expires_in: 0 }).success
    const exOk = exchange.safeParse({ token: 'tok_123', authorized_url: 'https://p.example/done', user: { email: 'a@b' } }).success
    const exBad = exchange.safeParse({ token: 'bad tok', authorized_url: 'https://p.example/done' }).success

    emit(id, 2, 'body_limit_biz_error_and_schemas', {
      limit_code: eLimit.code,
      limit_cancelled: limitCancelled,
      biz_code: eBiz.code,
      json_code: eJson.code,
      init_ok: initOk,
      init_bad: initBad,
      ex_ok: exOk,
      ex_bad: exBad,
    })
  } finally {
    globalThis.fetch = origFetch
  }
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_details_and_notifications'
  const origFetch = globalThis.fetch
  const ac = new AbortController()
  const p1 = profile({ id: 'u1', email: 'e@x', mobile: '138', mobile_number: '139', id_profile: { name: 'Alice', picture: 'https://i/p.png' } })
  const p2 = profile({ email: 'e@x', mobile: '', mobile_number: '139', id_profile: { name: '', picture: null } })
  const p3 = profile({ id: null, email: '' })
  const pBad = errInfo(() => profile({ email: 123 })).code

  try {
    globalThis.fetch = (async () => jsonResp({
      code: 0,
      data: { biz_code: 0, biz_data: { normal_wallets: [{ currency: 'CNY', balance: '0E-16' }], bonus_wallets: [{ currency: 'USD', balance: '1.5' }] } },
    })) as typeof fetch
    const balOk = await readAccountDetail('balance', 'https://p.example', 'tok', ac.signal, {})

    globalThis.fetch = (async () => jsonResp({ code: 40003, data: { biz_code: 0, biz_data: {} } })) as typeof fetch
    const bal40003 = await asyncErrInfo(() => readAccountDetail('balance', 'https://p.example', 'tok', ac.signal, {}))

    globalThis.fetch = (async () => jsonResp({ code: 0, data: { biz_code: 9, biz_data: {} } })) as typeof fetch
    const balFail = await readAccountDetail('balance', 'https://p.example', 'tok', ac.signal, {})

    emit(id, 1, 'profile_and_read_account_detail', {
      p1,
      p2,
      p3,
      p_bad: pBad,
      bal_ok: balOk,
      bal_40003_unauth: bal40003.isUnauth,
      bal_fail: balFail,
    })

    const validNotif = {
      id: 'n/1',
      created_at: '2026-01-01T00:00:00Z',
      display_until: null,
      title: 'T',
      body: 'B',
      actions: [{ label: 'Go', style: 'primary', target: { type: 'app_route', name: 'account' } }],
      data: { k: 1 },
    }
    const badNotif = { id: 'bad', created_at: 'nope', display_until: null, title: 'T', body: 'B', actions: [] }
    globalThis.fetch = (async () => jsonResp({
      code: 0,
      data: { biz_code: 0, biz_data: { next_poll_after: 30, notifications: [badNotif, validNotif] } },
    })) as typeof fetch
    const batch = await readNotifications('https://p.example', 'tok', ac.signal, {})

    globalThis.fetch = (async () => jsonResp({
      code: 0,
      data: { biz_code: 0, biz_data: { next_poll_after: 9999999, notifications: [] } },
    })) as typeof fetch
    const badPoll = await asyncErrInfo(() => readNotifications('https://p.example', 'tok', ac.signal, {}))

    let contentUrl = ''
    globalThis.fetch = (async (u: string | URL) => {
      contentUrl = String(u)
      return jsonResp({ code: 0, data: { biz_code: 0, biz_data: validNotif } })
    }) as typeof fetch
    const contentOk = await readNotificationContent('https://p.example', 'tok', 'n/1' as AccountNotificationId, ac.signal, {})
    const contentMismatch = await asyncErrInfo(() =>
      readNotificationContent('https://p.example', 'tok', 'other' as AccountNotificationId, ac.signal, {}))

    globalThis.fetch = (async () => jsonResp({ code: 0, data: { biz_code: 0, biz_data: { acked: true } } })) as typeof fetch
    await sendNotificationEvent('https://p.example', 'tok', 'n/1' as AccountNotificationId, 'displayed', ac.signal, {})
    globalThis.fetch = (async () => jsonResp({ code: 0, data: { biz_code: 0, biz_data: { acked: 'yes' } } })) as typeof fetch
    const evBad = await asyncErrInfo(() =>
      sendNotificationEvent('https://p.example', 'tok', 'n/1' as AccountNotificationId, 'dismissed', ac.signal, {}))

    emit(id, 2, 'notifications_list_content_and_events', {
      batch_count: batch.notifications.length,
      batch_first_id: batch.notifications[0]?.id,
      batch_poll: batch.nextPollAfterSeconds,
      bad_poll_code: badPoll.code,
      content_url: contentUrl,
      content_id: contentOk.id,
      content_mismatch_code: contentMismatch.code,
      ev_bad_code: evBad.code,
    })
  } finally {
    globalThis.fetch = origFetch
  }
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_account_tasks_and_logout_retry'
  const origFetch = globalThis.fetch
  const cancelled: Array<{ id: string; cause: unknown; opts: unknown }> = []
  let signInEmitted = 0

  const mkAgent = (aid: string, status: string, provider?: string) => ({
    status,
    session: { requestContext: () => (provider === undefined ? undefined : { provider }) },
    cancel: (cause: unknown, opts: unknown) => { cancelled.push({ id: aid, cause, opts }) },
  })
  const a1 = mkAgent('a1', 'running', 'deepseek-account')
  const a2 = mkAgent('a2', 'idle', 'deepseek-account')
  const a3 = mkAgent('a3', 'running', 'other')

  const ctx = new Context()
  ctx.provide('agents', { list: () => [a1, a2, a3] } as any)
  ctx.on('deepseek-account/model-sign-in-required', () => { signInEmitted += 1 })
  installAccountTaskCancellation(ctx)

  ctx.emit('agent/error', { error: new LlmError('need login', 'ACCOUNT_SIGN_IN_REQUIRED') } as any)
  ctx.emit('agent/error', { error: new LlmError('other', 'OTHER') } as any)
  ctx.emit('deepseek-account/signed-out' as any)

  emit(id, 1, 'account_tasks_policy', {
    a1_match: isRunningAccountTask(a1 as any),
    a2_match: isRunningAccountTask(a2 as any),
    a3_match: isRunningAccountTask(a3 as any),
    sign_in_emitted: signInEmitted,
    cancelled,
  })

  const keepAlive = setInterval(() => {}, 1000)
  try {
    let calls = 0
    const ac = new AbortController()
    globalThis.fetch = (async () => {
      calls += 1
      if (calls < 3) return new Response('err', { status: 500 })
      return jsonResp({ code: 0, data: { biz_code: 0, biz_data: {} } })
    }) as typeof fetch
    await revokeAccount('https://p.example', 'tok', { maxRetries: 3, delayMs: 1, requestTimeoutMs: 5000 }, ac.signal, {})

    let exhaustCalls = 0
    globalThis.fetch = (async () => {
      exhaustCalls += 1
      return new Response('err', { status: 500 })
    }) as typeof fetch
    await revokeAccount('https://p.example', 'tok', { maxRetries: 2, delayMs: 1, requestTimeoutMs: 5000 }, ac.signal, {})

    let abortedCalls = 0
    const ab = new AbortController()
    ab.abort()
    globalThis.fetch = (async () => {
      abortedCalls += 1
      return jsonResp({ code: 0, data: { biz_code: 0, biz_data: {} } })
    }) as typeof fetch
    await revokeAccount('https://p.example', 'tok', { maxRetries: 2, delayMs: 1, requestTimeoutMs: 5000 }, ab.signal, {})

    emit(id, 2, 'revoke_account_retries_and_abort', {
      retry_calls: calls,
      exhaust_calls: exhaustCalls,
      aborted_calls: abortedCalls,
    })
  } finally {
    clearInterval(keepAlive)
    globalThis.fetch = origFetch
  }
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
