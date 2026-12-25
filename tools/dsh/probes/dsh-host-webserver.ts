import { Context } from './rc/vendor/cordis/src/index.ts'
import type { PeerScope } from './rc/packages/typert/protocol/src/index.ts'
import WebServer, {
  bindUrlHost,
  isLoopbackHost,
  isWildcardHost,
  normalizeBindAddress,
  renderIndexInjections,
  type IndexInjection,
} from './rc/packages/host/webserver/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function errMsg(fn: () => unknown): string {
  try {
    fn()
    return ''
  } catch (e: unknown) {
    return e instanceof Error ? e.message : String(e)
  }
}

async function case1(): Promise<void> {
  const id = 'case_1_ip_predicates_and_config_schema'
  const acceptHosts = [
    '127.0.0.1', '10.1.2.3', '0.1.2.3', '::1', 'fd00::1',
    '::ffff:10.1.2.3', '::ffff:0.1.2.3', '0:0:0:0:0:0:0:1',
    'fe80::1%lo', '::0.0.0.1', '::0.0.0.1%lo', '::127.0.0.1',
  ]
  const wildcardHosts = [
    '0.0.0.0', '::', '::0', '0000::', '0::', '0:0:0:0:0:0:0:0',
    '::0.0.0.0', '::0.0.0.0%lo', '::%lo', '::ffff:0.0.0.0',
    '::ffff:0:0', '::ffff:0000:0000', '0:0:0:0:0:ffff:0:0',
    '0:0:0:0:0:ffff:0.0.0.0', '::ffff:0.0.0.0%eth0',
  ]
  const invalidHosts = ['localhost', 'example.com', '*', '[::]', '[fd00::1]', '10.1.2.3/8']
  const loopTrue = [
    '127.0.0.1', '127.8.9.10', '::1', '0:0:0:0:0:0:0:1',
    '::ffff:127.0.0.1', '::ffff:7f00:1', '::1%lo', '::0.0.0.1', '::0.0.0.1%lo',
  ]
  const loopFalse = [
    '10.1.2.3', '::ffff:10.1.2.3', 'fd00::1', 'fe80::1%lo',
    '::2', 'localhost', '::127.0.0.1', '::127.0.0.1%lo', '::0.0.0.2',
  ]

  const normRows = [
    '::0.0.0.1', '::0.0.0.1%lo', '::127.0.0.1', '::1',
    '10.1.2.3', '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:10.1.2.3',
  ].map(h => normalizeBindAddress(h))
  const urlRows = [
    '127.0.0.1', '::ffff:127.0.0.1%lo', '::1', '::0.0.0.1%lo',
    '10.1.2.3', 'fd00::1', 'fe80::1%eth0', '::127.0.0.1%lo',
  ].map(h => bindUrlHost(h) ?? null)

  emit(id, 1, 'ip_predicates_and_formats', {
    accept_ok: acceptHosts.every(h => WebServer.Config({ host: h, port: 0 }).host === h),
    wildcard_all: wildcardHosts.every(h => isWildcardHost(h)),
    wildcard_cfg_rejected: wildcardHosts.every(h =>
      errMsg(() => WebServer.Config({ host: h, port: 0 })).includes('is an unspecified (wildcard) address')),
    invalid_cfg_rejected: invalidHosts.every(h =>
      errMsg(() => WebServer.Config({ host: h, port: 0 })).includes('is not a concrete IPv4 or IPv6 address literal')),
    loop_true_all: loopTrue.every(h => isLoopbackHost(h)),
    loop_false_none: loopFalse.every(h => !isLoopbackHost(h)),
    norm_rows: normRows,
    url_rows: urlRows,
    norm_invalid_msg: errMsg(() => normalizeBindAddress('localhost')),
  })

  const dflt = WebServer.Config({ host: '127.0.0.1', port: 0 })
  const nullTls = WebServer.Config({ host: '127.0.0.1', port: 8080, tls: null as any })
  const withTls = WebServer.Config({
    host: '127.0.0.1',
    port: 443,
    tls: { certFile: 'c.pem', keyFile: 'k.pem' },
    compression: 'gzip',
    compressionLevel: 5,
    compressionThresholdBytes: 128,
  })
  const badPort = errMsg(() => WebServer.Config({ host: '127.0.0.1', port: 70000 }))
  const badTls = errMsg(() => WebServer.Config({ host: '127.0.0.1', port: 0, tls: { certFile: 'c.pem' } as any }))
  emit(id, 2, 'config_defaults_and_tls', {
    dflt_compression: dflt.compression,
    dflt_level: dflt.compressionLevel,
    dflt_threshold: dflt.compressionThresholdBytes,
    dflt_tls_is_undef: dflt.tls === undefined,
    null_tls_is_null: nullTls.tls === null,
    with_tls_cert: withTls.tls?.certFile,
    with_tls_compression: withTls.compression,
    with_tls_level: withTls.compressionLevel,
    with_tls_threshold: withTls.compressionThresholdBytes,
    bad_port_rejected: badPort.length > 0,
    bad_tls_rejected: badTls.length > 0,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_service_origin_and_route_registrations'
  const httpSrv = new WebServer(new Context(), WebServer.Config({ host: '127.0.0.1', port: 0 }))
  const nullTlsSrv = new WebServer(new Context(), WebServer.Config({ host: '127.0.0.1', port: 0, tls: null as any }))
  const tlsSrv = new WebServer(new Context(), WebServer.Config({
    host: '127.0.0.1', port: 0, tls: { certFile: 'c.pem', keyFile: 'k.pem' },
  }))
  const zoneSrv = new WebServer(new Context(), WebServer.Config({ host: 'fe80::1%eth0', port: 0 }))

  emit(id, 1, 'getters_and_origin_errors', {
    host: httpSrv.host,
    port_is_undef: httpSrv.port === undefined,
    http_proto: httpSrv.protocol,
    null_tls_proto: nullTlsSrv.protocol,
    https_proto: tlsSrv.protocol,
    unbound_err: errMsg(() => httpSrv.getOrigin()),
    zone_err: errMsg(() => zoneSrv.getOrigin()),
  })

  const dEx = httpSrv.register({ kind: 'exact', path: '/health', handler: () => {} })
  const dupEx = errMsg(() => httpSrv.register({ kind: 'exact', path: '/health', handler: () => {} }))
  dEx()
  const reEx = errMsg(() => httpSrv.register({ kind: 'exact', path: '/health', handler: () => {} }))

  const dPre = httpSrv.register({ kind: 'prefix', path: '/api', handler: () => {} })
  const dupPre = errMsg(() => httpSrv.register({ kind: 'prefix', path: '/api', handler: () => {} }))
  dPre()

  const dUp = httpSrv.registerUpgrade({ path: '/ws', handler: () => {} })
  const dupUp = errMsg(() => httpSrv.registerUpgrade({ path: '/ws', handler: () => {} }))
  dUp()
  const reUp = errMsg(() => httpSrv.registerUpgrade({ path: '/ws', handler: () => {} }))

  const dFb = httpSrv.registerFallback(() => {})
  const dupFb = errMsg(() => httpSrv.registerFallback(() => {}))
  dFb()
  const reFb = errMsg(() => httpSrv.registerFallback(() => {}))

  emit(id, 2, 'registration_collisions_and_dispose', {
    dup_exact: dupEx,
    re_exact_ok: reEx === '',
    dup_prefix: dupPre,
    dup_upgrade: dupUp,
    re_upgrade_ok: reUp === '',
    dup_fallback: dupFb,
    re_fallback_ok: reFb === '',
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_read_resource_precedence_and_head_cancel'
  const ctx = new Context()
  const srv = new WebServer(ctx, WebServer.Config({ host: '127.0.0.1', port: 0 }))
  const peer = { id: 'peer-42' } as unknown as PeerScope
  let headCancelled = false

  const mkRes = (tag: string) => async (_req: Request, p?: PeerScope) => {
    const stream = new ReadableStream({
      start(ctrl) {
        ctrl.enqueue(new TextEncoder().encode(`${tag}:${(p as any)?.id ?? 'none'}`))
        ctrl.close()
      },
      cancel() {
        headCancelled = true
      },
    })
    return new Response(stream, { status: 200, headers: { 'x-tag': tag } })
  }

  const rPostUnmatched = await srv.readResource(new Request('http://x/nope', { method: 'POST' }), peer)
  const rUnclaimed = await srv.readResource(new Request('http://x/nope', { method: 'GET' }), peer)

  srv.register({ kind: 'exact', path: '/api/v1/health', resource: mkRes('exact') })
  srv.register({ kind: 'prefix', path: '/api', resource: mkRes('short') })
  srv.register({ kind: 'prefix', path: '/api/v1', resource: mkRes('long') })
  srv.register({ kind: 'exact', path: '/handler', handler: () => {} })
  srv.registerFallback({ resource: mkRes('fallback') })

  const rPostHandler = await srv.readResource(new Request('http://x/handler', { method: 'POST' }), peer)
  const rExact = await srv.readResource(new Request('http://x/api/v1/health', { method: 'GET' }), peer)
  const rLong = await srv.readResource(new Request('http://x/api/v1/items?x=1', { method: 'GET' }), peer)
  const rShort = await srv.readResource(new Request('http://x/api/other', { method: 'GET' }), peer)
  const rBoundary = await srv.readResource(new Request('http://x/api-v2', { method: 'GET' }), peer)
  const rHandler = await srv.readResource(new Request('http://x/handler', { method: 'GET' }), peer)

  emit(id, 1, 'method_guard_and_route_precedence', {
    post_unmatched_status: rPostUnmatched.status,
    post_unmatched_allow: rPostUnmatched.headers.get('allow'),
    post_handler_status: rPostHandler.status,
    unclaimed_status: rUnclaimed.status,
    exact_tag: rExact.headers.get('x-tag'),
    exact_body: await rExact.text(),
    long_tag: rLong.headers.get('x-tag'),
    short_tag: rShort.headers.get('x-tag'),
    boundary_tag: rBoundary.headers.get('x-tag'),
    handler_status: rHandler.status,
  })

  const rHead = await srv.readResource(new Request('http://x/api/v1/items', { method: 'HEAD' }), peer)
  emit(id, 2, 'head_cancels_and_strips_body', {
    head_status: rHead.status,
    head_tag: rHead.headers.get('x-tag'),
    head_body_null: rHead.body === null,
    head_cancelled: headCancelled,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_index_injections_and_taps'
  const rows: IndexInjection[] = [
    { kind: 'global', name: 'k<1', value: { html: '</script>' } },
    { kind: 'global', name: 'u', value: undefined },
    { kind: 'style', text: 'body{margin:0}' },
    { kind: 'script-preload', src: '/a.js?x=1&y="2"<3>' },
    { kind: 'script-src', placement: 'head', src: '/h.js?a=1&b=2' },
    { kind: 'script', placement: 'body', text: 'console.log(1)' },
    { kind: 'html', placement: 'body', html: '<div id="m"></div>' },
  ]
  const rendered = renderIndexInjections('<!doctype html><header></header><HEAD lang="en"><title>t</title></HEAD><BODY class="x"><main></main></BODY>', rows)
  const headless = renderIndexInjections('<p>hi</p>', [{ kind: 'style', text: 'p{}' }])
  const badRowErr = errMsg(() => renderIndexInjections('<head></head><body></body>', [{ kind: 'bogus' } as unknown as IndexInjection]))
  emit(id, 1, 'render_index_injections_all_kinds', {
    rendered,
    headless,
    bad_row_err: badRowErr,
  })

  const ctx = new Context()
  const srv = new WebServer(ctx, WebServer.Config({ host: '127.0.0.1', port: 0 }))
  let count = 0
  ctx.on('webserver/index-inject', (table, peer) => {
    count += 1
    table.push({ kind: 'global', name: '__P__', value: { id: (peer as any).id, n: count } })
  })
  const d1 = srv.tapIndex(h => `${h}<!--t1-->`)
  srv.tapIndex(h => `${h}<!--t2-->`)
  const out1 = srv.renderIndex('<head></head><body></body>', { id: 'p1' } as unknown as PeerScope)
  d1()
  const out2 = srv.renderIndex('<head></head><body></body>', { id: 'p2' } as unknown as PeerScope)
  emit(id, 2, 'collect_fresh_per_render_and_taps', {
    out1,
    out2,
  })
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
