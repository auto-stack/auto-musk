import {
  clearedProxyEnv,
  createRouteDispatcher,
  installProxyFromEnvironment,
  proxyEnvironmentForChild,
  proxyRouteFor,
} from '@deepseek-ai/dsh-http-proxy'
import {
  DIRECT_POLICY,
  LOOPBACK_NO_PROXY,
  PROXY_ENV_NAMES,
  bypassesProxy,
  isLoopbackHost,
  isSupportedProxyUrl,
  proxyForUrl,
  resolveProxyPolicy,
  type EnvLookup,
} from './rc/packages/util/http-proxy/src/policy.ts'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

function makeEnv(values: Record<string, string>): EnvLookup {
  return {
    get(name: string) {
      return Object.prototype.hasOwnProperty.call(values, name)
        ? { value: values[name] as string }
        : undefined
    },
  }
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_loopback_and_bypass'
  trace(c, 1, 'loopback_host_classification', {
    localhost: isLoopbackHost('localhost'),
    subLocalhost: isLoopbackHost('app.localhost'),
    notLocalhost: isLoopbackHost('notlocalhost'),
    v4_127_0_0_53: isLoopbackHost('127.0.0.53'),
    v4_bad_octet: isLoopbackHost('127.999.1.1'),
    v4_1270: isLoopbackHost('1270.0.0.1'),
    v4_zero: isLoopbackHost('0.0.0.0'),
    v6_loop: isLoopbackHost('[::1]'),
    v6_unspec: isLoopbackHost('::'),
    mappedDotLoop: isLoopbackHost('::ffff:127.0.0.1'),
    mappedHexLoop: isLoopbackHost('::ffff:7f00:1'),
    mappedHexNonLoop: isLoopbackHost('::ffff:a00:1'),
    external: isLoopbackHost('10.0.0.5'),
    loopbackCount: LOOPBACK_NO_PROXY.length,
  })

  trace(c, 2, 'bypass_matching_rules', {
    exact: bypassesProxy('example.com', new URL('http://example.com/a')),
    sub: bypassesProxy('example.com', new URL('http://sub.example.com/a')),
    suffixFalse: bypassesProxy('example.com', new URL('http://notexample.com/a')),
    dotPrefix: bypassesProxy('.example.com', new URL('http://sub.example.com/a')),
    starPrefix: bypassesProxy('*.example.com', new URL('http://sub.example.com/a')),
    trailingDot: bypassesProxy('example.com', new URL('http://example.com./a')),
    wildAll: bypassesProxy('*', new URL('http://anything.example/a')),
    defaultHttpPort: bypassesProxy('example.com:80', new URL('http://example.com/a')),
    defaultHttpsPort: bypassesProxy('example.com:443', new URL('https://example.com/a')),
    wrongPort: bypassesProxy('example.com:8080', new URL('http://example.com:9090/a')),
    bareIpv6: bypassesProxy('::1', new URL('http://[::1]:3000/a')),
    bracketIpv6PortOk: bypassesProxy('[::1]:3000', new URL('http://[::1]:3000/a')),
    bracketIpv6PortBad: bypassesProxy('[::1]:3000', new URL('http://[::1]:4000/a')),
    cidrNoMatch: bypassesProxy('10.0.0.0/8', new URL('http://10.1.2.3/a')),
    blankSkipped: bypassesProxy(' , , [ , .', new URL('http://example.com/a')),
  })
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_resolve_precedence_and_diagnostics'
  const P = 'http://127.0.0.1:7897'
  const Q = 'http://127.0.0.1:8080'

  const rEmpty = resolveProxyPolicy(makeEnv({}))
  const rBoth = resolveProxyPolicy(makeEnv({ HTTP_PROXY: P, HTTPS_PROXY: Q, NO_PROXY: 'example.com' }))
  const rLower = resolveProxyPolicy(makeEnv({ http_proxy: P, HTTP_PROXY: Q }))
  const rBlankLower = resolveProxyPolicy(makeEnv({ http_proxy: '   ', HTTP_PROXY: P }))
  const rHttpsOnly = resolveProxyPolicy(makeEnv({ HTTPS_PROXY: P }))
  const rAll = resolveProxyPolicy(makeEnv({ ALL_PROXY: P }))
  const rStar = resolveProxyPolicy(makeEnv({ HTTP_PROXY: P, NO_PROXY: '*' }))
  const rDedup = resolveProxyPolicy(makeEnv({ HTTP_PROXY: P, NO_PROXY: 'localhost, 127.0.0.1' }))

  trace(c, 1, 'resolve_precedence_and_loopback', {
    emptyIsDirect: rEmpty.policy.source === DIRECT_POLICY.source && rEmpty.policy.noProxy === '',
    bothNoProxy: rBoth.policy.noProxy,
    lowerWins: rLower.policy.httpProxy,
    blankLowerFallsToUpper: rBlankLower.policy.httpProxy,
    httpsOnlyHttpUnset: rHttpsOnly.policy.httpProxy === undefined,
    httpsOnlyHttps: rHttpsOnly.policy.httpsProxy,
    allCoversBoth: rAll.policy.httpProxy === P && rAll.policy.httpsProxy === P,
    starPreserved: rStar.policy.noProxy,
    dedupNoProxy: rDedup.policy.noProxy,
  })

  const rRefusedSocks = resolveProxyPolicy(makeEnv({ HTTPS_PROXY: 'socks5://127.0.0.1:1080', HTTP_PROXY: P }))
  const rRefusedBad = resolveProxyPolicy(makeEnv({ HTTPS_PROXY: 'not a url', ALL_PROXY: P }))
  const rFtp = resolveProxyPolicy(makeEnv({ HTTP_PROXY: 'ftp://proxy.example' }))

  trace(c, 2, 'diagnostics_and_no_fallback_on_refusal', {
    socksHttpKept: rRefusedSocks.policy.httpProxy,
    socksHttpsDirect: rRefusedSocks.policy.httpsProxy === undefined,
    socksKind: rRefusedSocks.diagnostics[0]?.kind ?? '',
    socksMsg: rRefusedSocks.diagnostics[0]?.message ?? '',
    badHttpsDirect: rRefusedBad.policy.httpsProxy === undefined,
    badHttpFromAll: rRefusedBad.policy.httpProxy,
    badKind: rRefusedBad.diagnostics[0]?.kind ?? '',
    badOrigin: rRefusedBad.diagnostics[0]?.origin ?? '',
    ftpMsg: rFtp.diagnostics[0]?.message ?? '',
    wsRouteNone: proxyForUrl(rBoth.policy, new URL('ws://example.com/')) === undefined,
    supportedHttp: isSupportedProxyUrl(P),
    supportedSocks: isSupportedProxyUrl('socks5://127.0.0.1:1080'),
    supportedBad: isSupportedProxyUrl('not a url'),
  })
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_child_env_and_cleared_overlay'
  const saved: Record<string, string | undefined> = {}
  for (const name of PROXY_ENV_NAMES) {
    saved[name] = process.env[name]
    Reflect.deleteProperty(process.env, name)
  }
  try {
    const cleared = clearedProxyEnv()
    const clearedKeys = Object.keys(cleared)
    const allClearedUndef = clearedKeys.every(k => cleared[k] === undefined)

    process.env.HTTP_PROXY = 'http://127.0.0.1:7897'
    process.env.HTTPS_PROXY = 'socks5://127.0.0.1:1080'
    const msgs1: string[] = []
    const d1 = await installProxyFromEnvironment(
      makeEnv({ HTTP_PROXY: 'http://127.0.0.1:7897', HTTPS_PROXY: 'socks5://127.0.0.1:1080' }),
      m => { msgs1.push(m) },
    )
    const childSocks = proxyEnvironmentForChild()
    await d1()

    trace(c, 1, 'cleared_overlay_and_socks_child_env', {
      clearedCount: clearedKeys.length,
      allClearedUndef,
      diagCount: msgs1.length,
      nodeFlagWithheld: !Object.prototype.hasOwnProperty.call(childSocks, 'NODE_USE_ENV_PROXY'),
      keptSocksUpper: childSocks.HTTPS_PROXY ?? '',
      keptHttpUpper: childSocks.HTTP_PROXY ?? '',
    })

    for (const name of PROXY_ENV_NAMES) Reflect.deleteProperty(process.env, name)
    process.env.ALL_PROXY = 'http://127.0.0.1:9000'
    const d2 = await installProxyFromEnvironment(
      makeEnv({ ALL_PROXY: 'http://127.0.0.1:9000', NO_PROXY: 'corp.test' }),
      () => undefined,
    )
    const allProxyActive = process.env.ALL_PROXY ?? ''
    const childAll = proxyEnvironmentForChild()
    await d2()

    trace(c, 2, 'all_proxy_child_env_sets_node_flag', {
      nodeFlag: childAll.NODE_USE_ENV_PROXY ?? '',
      httpLower: childAll.http_proxy ?? '',
      httpsUpper: childAll.HTTPS_PROXY ?? '',
      noProxyLower: childAll.no_proxy ?? '',
      allProxyUntouched: allProxyActive,
    })
  } finally {
    for (const name of PROXY_ENV_NAMES) {
      if (saved[name] === undefined) Reflect.deleteProperty(process.env, name)
      else process.env[name] = saved[name]
    }
  }
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_layered_install_and_dispatcher'
  const saved: Record<string, string | undefined> = {}
  for (const name of PROXY_ENV_NAMES) {
    saved[name] = process.env[name]
    Reflect.deleteProperty(process.env, name)
  }
  try {
    const before = proxyRouteFor(new URL('https://api.example/v1'))
    const dOuter = await installProxyFromEnvironment(
      makeEnv({ HTTP_PROXY: 'http://127.0.0.1:7001', NO_PROXY: 'direct.test' }),
      () => undefined,
    )
    const outerExt = proxyRouteFor(new URL('https://api.example/v1'))
    const outerLoop = proxyRouteFor(new URL('http://127.0.0.2:8080/'))
    const outerByp = proxyRouteFor(new URL('https://direct.test/'))

    const dDirect = await installProxyFromEnvironment(makeEnv({}), () => undefined)
    const innerDirect = proxyRouteFor(new URL('https://api.example/v1'))
    const envWhileDirect = process.env.HTTP_PROXY ?? ''
    await dDirect()

    const afterDirectDispose = proxyRouteFor(new URL('https://api.example/v1'))
    const envAfterDirectDispose = process.env.HTTP_PROXY ?? ''
    await dOuter()

    trace(c, 1, 'layered_install_and_direct_override', {
      beforeProxied: before.proxied,
      outerExtProxied: outerExt.proxied,
      outerExtProxy: outerExt.proxied ? outerExt.proxy : '',
      outerLoopProxied: outerLoop.proxied,
      outerBypProxied: outerByp.proxied,
      innerDirectProxied: innerDirect.proxied,
      envRestoredWhileDirect: envWhileDirect === '',
      afterDirectDisposeProxied: afterDirectDispose.proxied,
      afterDirectDisposeProxy: afterDirectDispose.proxied ? afterDirectDispose.proxy : '',
      envAfterDirectDispose,
    })

    const disp = await createRouteDispatcher(makeEnv({ HTTP_PROXY: 'http://127.0.0.1:7002' }), { allowH2: false })
    const dispDirect = await createRouteDispatcher(makeEnv({}), { allowH2: false })
    await disp.close()
    await dispDirect.close()
    const afterOuterDispose = proxyRouteFor(new URL('https://api.example/v1'))

    trace(c, 2, 'route_dispatcher_lifecycle_and_restore', {
      outerDisposedDirect: !afterOuterDispose.proxied,
      dispCreated: disp !== undefined,
      dispDirectCreated: dispDirect !== undefined,
      envClearedAfterOuter: process.env.HTTP_PROXY === undefined,
    })
  } finally {
    for (const name of PROXY_ENV_NAMES) {
      if (saved[name] === undefined) Reflect.deleteProperty(process.env, name)
      else process.env[name] = saved[name]
    }
  }
  console.log(`CASE_PASS|${c}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
