import { Context } from './rc/vendor/cordis/src/index.ts'
import { credentialKey } from './rc/packages/credentials/credentials/src/index.ts'
import AuthorizationService from './rc/packages/credentials/authorization/src/index.ts'
import DeepSeekAccount, { type AccountClientMetadata, type AccountNotificationId } from './rc/packages/credentials/deepseek-account/src/index.ts'
import { PlatformAuthError } from './rc/packages/credentials/deepseek-account/src/protocol.ts'

const KEY = credentialKey('deepseek-account-platform', 'default')
const CLIENT: AccountClientMetadata = { version: '1.0.0', locale: 'en-US', timezoneOffsetSeconds: 0 }

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function jsonResp(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json' } })
}

function envOk(bizData: unknown): unknown {
  return { code: 0, data: { biz_code: 0, biz_data: bizData } }
}

function makeHarness(config: Record<string, unknown> = {}) {
  const records = new Map<string, any>()
  const events: string[] = []
  const routes = new Map<string, any>()
  const ctx = new Context() as any
  ctx.provide('credentials', {
    readRecord: async (k: string) => records.get(k),
    describeRecord: async (k: string) => ({ configured: records.has(k) }),
    deleteRecord: async (k: string) => {
      records.delete(k)
      ctx.emit('credentials/record-updated', k)
    },
    modifyRecord: async (k: string, fn: (cur: any) => Promise<any>) => {
      const next = await fn(records.get(k))
      if (next !== undefined) {
        records.set(k, next)
        ctx.emit('credentials/record-updated', k)
      }
      return records.get(k)
    },
  })
  ctx.provide('webServer', {
    register: (route: any) => {
      routes.set(route.path, route.handler)
      return () => { routes.delete(route.path) }
    },
  })
  new AuthorizationService(ctx)
  ctx.on('deepseek-account/session-expired', () => { events.push('session-expired') })
  ctx.on('deepseek-account/signed-out', () => { events.push('signed-out') })
  const acct = new DeepSeekAccount(ctx, config)
  return { ctx, acct, records, events, routes }
}

async function errCode(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn()
    return ''
  } catch (e: unknown) {
    return e instanceof PlatformAuthError ? e.code : (e instanceof Error ? e.message : String(e))
  }
}

function syncErrMsg(fn: () => unknown): string {
  try {
    fn()
    return ''
  } catch (e: unknown) {
    return e instanceof Error ? e.message : String(e)
  }
}

async function case1(): Promise<void> {
  const id = 'case_1_config_init_and_state'
  const badInf = syncErrMsg(() => makeHarness({ inferenceOrigin: 'https://api.example/v1' }))
  const h = makeHarness({
    requestHeaders: { cookie: 'a=1; b=2', 'x-base': '1' },
    accountRequestHeaders: { cookie: 'b=9; c=3', 'x-acc': '2' },
    embeddedPageDist: 'beta',
  })
  const st0 = await h.acct.getState()
  h.records.set(KEY, { kind: 'grant', payload: { version: 1, token: 'tok_other', issuer: 'https://other.example' } })
  await h.acct[Symbol.for('cordis.init') as any]?.()
  const afterMismatch = h.records.has(KEY)
  emit(id, 1, 'config_and_init_mismatch', {
    bad_inf_rejected: badInf.includes('inferenceOrigin must be an HTTP(S) origin'),
    st0_status: st0.status,
    usage_url: st0.links.usageUrl,
    top_up_url: st0.links.topUpUrl,
    after_mismatch_has_key: afterMismatch,
  })

  const h2 = makeHarness()
  h2.records.set(KEY, { kind: 'grant', payload: { version: 99 } })
  const corruptCode = await errCode(() => h2.acct.getState())
  h2.records.set(KEY, { kind: 'grant', payload: { version: 1, token: 'tok_ok', issuer: 'https://platform.deepseek.com' } })
  const st1 = await h2.acct.getState()
  emit(id, 2, 'state_corrupt_and_stored', {
    corrupt_code: corruptCode,
    st1_status: st1.status,
    has_tasks_absent: h2.acct.hasRunningAccountTasks(),
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_resolve_token_and_platform_session'
  const h = makeHarness({
    requestHeaders: { cookie: 'a=1; b=2' },
    accountRequestHeaders: { cookie: 'b=9' },
    embeddedPageDist: 'dist-1',
  })
  h.records.set(KEY, { kind: 'grant', payload: { version: 1, token: 'tok_real', issuer: 'https://platform.deepseek.com' } })
  const okTok = await h.acct.resolveToken('https://api.deepseek.com/v1/messages')
  const wrongOrig = await h.acct.resolveToken('https://evil.example/v1/messages')
  const withUser = await h.acct.resolveToken('https://u:p@api.deepseek.com/v1/messages')
  h.records.set(KEY, { kind: 'grant', payload: { version: 1, token: 'dsh_mock_123', issuer: 'https://platform.deepseek.com' } })
  const mockTok = await h.acct.resolveToken('https://api.deepseek.com/v1/messages')
  h.records.set(KEY, { kind: 'grant', payload: { version: 1, token: 'tok_loop', issuer: 'http://127.0.0.1:3000' } })
  const loopTok = await h.acct.resolveToken('https://api.deepseek.com/v1/messages')
  emit(id, 1, 'resolve_token_guards', {
    ok_tok: okTok ?? null,
    wrong_orig: wrongOrig ?? null,
    with_user: withUser ?? null,
    mock_tok: mockTok ?? null,
    loop_tok: loopTok ?? null,
  })

  h.records.set(KEY, { kind: 'grant', payload: { version: 1, token: 'tok_real', issuer: 'https://platform.deepseek.com' } })
  const sess = await h.acct.getPlatformSession()
  emit(id, 2, 'platform_session_projection', {
    origin: sess?.origin ?? null,
    token: sess?.token ?? null,
    user_id: sess?.userId ?? null,
    dist: sess?.embeddedPageDist ?? null,
    cookie: sess?.requestHeaders?.cookie ?? null,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_profile_balance_notifications_and_expiry'
  const origFetch = globalThis.fetch
  const h = makeHarness()
  h.records.set(KEY, { kind: 'grant', payload: { version: 1, token: 'tok_1', issuer: 'https://platform.deepseek.com' } })
  try {
    globalThis.fetch = (async () => jsonResp(envOk({ id: 'u-1', email: 'a@b', id_profile: { name: 'Alice', picture: null } }))) as typeof fetch
    const pReady = await h.acct.getProfile(CLIENT)
    const sessAfter = await h.acct.getPlatformSession()
    globalThis.fetch = (async () => new Response('down', { status: 500 })) as typeof fetch
    const pFallback = await h.acct.getProfile(CLIENT)
    // Switching credential must invalidate cached profile.
    h.records.set(KEY, { kind: 'grant', payload: { version: 1, token: 'tok_2', issuer: 'https://platform.deepseek.com' } })
    const pCross = await h.acct.getProfile(CLIENT)
    emit(id, 1, 'profile_cache_and_invalidation', {
      ready_status: pReady?.status ?? null,
      session_uid: sessAfter?.userId ?? null,
      fallback_status: pFallback?.status ?? null,
      cross_grant_status: pCross?.status ?? null,
    })

    globalThis.fetch = (async () => jsonResp(envOk({ next_poll_after: 10, notifications: [] }))) as typeof fetch
    const notifs = await h.acct.getNotifications(CLIENT)
    globalThis.fetch = (async () => jsonResp(envOk({ acked: true }))) as typeof fetch
    const evOk = await h.acct.reportNotificationEvent('n1' as AccountNotificationId, 'displayed', CLIENT)
    await h.acct.rejectToken('wrong_tok')
    const afterWrongReject = h.records.has(KEY)
    await h.acct.rejectToken('tok_2')
    const afterRightReject = h.records.has(KEY)
    emit(id, 2, 'notifications_and_reject_token', {
      notif_poll: notifs?.nextPollAfterSeconds ?? null,
      ev_ok: evOk,
      after_wrong_reject: afterWrongReject,
      after_right_reject: afterRightReject,
      events: h.events,
    })
  } finally {
    globalThis.fetch = origFetch
  }
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_signin_callback_cancel_and_signout'
  const origFetch = globalThis.fetch
  const h = makeHarness({ logoutMaxRetries: 0 })
  const keepAlive = setInterval(() => {}, 1000)
  try {
    let sentState = ''
    globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
      const u = String(url)
      if (u.endsWith('/auth_init')) {
        const body = JSON.parse(String(init?.body ?? '{}'))
        sentState = body.state
        return jsonResp(envOk({ authorize_url: 'https://platform.deepseek.com/dsh/authorize?x=1', authorize_id: 'aid-1', expires_in: 60 }))
      }
      if (u.endsWith('/auth_exchange')) {
        return jsonResp(envOk({
          token: 'tok_new',
          authorized_url: 'https://platform.deepseek.com/dsh/authorized',
          user: { id: 'u-9', email: 'z@y', id_profile: { name: 'Zed', picture: null } },
        }))
      }
      return jsonResp(envOk({}))
    }) as typeof fetch

    await h.acct.startSignIn(CLIENT, 'http://127.0.0.1:8080', 'web')
    // Wait until waiting-browser
    for (let i = 0; i < 20; i++) {
      const s = await h.acct.getState()
      if (s.attempt?.phase === 'waiting-browser') break
      await Promise.resolve()
    }
    const cb = h.routes.get('/oauth/callback')
    let badStatus = 0
    cb({ method: 'GET', url: '/oauth/callback?code=c1&state=wrong' }, { writeHead(s: number) { badStatus = s; return { end() {} } } })
    let okStatus = 0
    let okLoc = ''
    cb({ method: 'GET', url: `/oauth/callback?code=c1&state=${sentState}` }, {
      writeHead(s: number, hdrs: Record<string, string>) { okStatus = s; okLoc = hdrs.location ?? ''; return { end() {} } },
    })
    for (let i = 0; i < 30; i++) {
      const s = await h.acct.getState()
      if (s.attempt?.phase === 'succeeded' || s.status === 'credential-stored') break
      await new Promise(r => setTimeout(r, 1))
    }
    const pOneShot = await h.acct.getProfile(CLIENT)
    const afterSignIn = await h.acct.getState()
    emit(id, 1, 'signin_callback_and_oneshot_profile', {
      bad_status: badStatus,
      ok_status: okStatus,
      ok_loc_has_source: okLoc.includes('login_source=web'),
      after_status: afterSignIn.status,
      oneshot_uid: pOneShot?.status === 'ready' ? pOneShot.value.id : null,
      device_created: h.records.has(credentialKey('deepseek-account-platform', 'device')),
    })

    const afterSignOut = await h.acct.signOut(CLIENT)
    h.records.set(KEY, { kind: 'grant', payload: { version: 1, token: 'tok_x', issuer: 'https://other.example' } })
    const mismatchSignOutCode = await errCode(() => h.acct.signOut(CLIENT))
    emit(id, 2, 'signout_and_issuer_guard', {
      after_signout_status: afterSignOut.status,
      key_removed: !afterSignOut.attempt && afterSignOut.status === 'signed-out',
      mismatch_signout_code: mismatchSignOutCode,
      has_signed_out_event: h.events.includes('signed-out'),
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
