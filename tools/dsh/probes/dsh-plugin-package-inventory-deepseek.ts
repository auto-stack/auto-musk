// Differential probe for PLAN-274 (`@deepseek-ai/dsh-plugin-package-inventory-deepseek`).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { FiberState } from './rc/vendor/cordis/src/fiber.ts'
import {
  Config,
  apply,
  inject,
  name,
} from './rc/packages/llm/plugin-package-inventory-deepseek/src/index.ts'

function makeRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'dsh-ppi-probe-'))
  for (const [rel, body] of [
    ['node_modules/@scope/pkg-a/package.json', JSON.stringify({ name: '@scope/pkg-a', version: '1.0.0' })],
    ['node_modules/pkg-b/package.json', JSON.stringify({ name: 'pkg-b', version: '2.0.0' })],
    ['node_modules/pkg-nover/package.json', JSON.stringify({ name: 'pkg-nover', version: '  ' })],
    ['node_modules/pkg-bad/package.json', '{invalid json'],
    ['package.json', JSON.stringify({ type: 'module' })],
    ['loose.js', 'export const x = 1'],
  ] as const) {
    const full = join(root, rel)
    mkdirSync(join(full, '..'), { recursive: true })
    writeFileSync(full, body)
  }
  return root
}

function makeHarness(root: string, enabled: boolean, entries: any[]) {
  const st: {
    extKey: string | undefined
    contributor: any
    warnCount: number
    disposed: number
  } = { extKey: undefined, contributor: null, warnCount: 0, disposed: 0 }
  const baseUrl = pathToFileURL(join(root, 'index.js')).href
  const ctx: any = {
    baseUrl,
    deepseekLlmApiExtensions: {
      register(key: string, contributor: any) {
        st.extKey = key
        st.contributor = contributor
        return () => { st.disposed += 1 }
      },
    },
    loader: {
      entries: () => entries,
    },
    logger: {
      warn: () => { st.warnCount += 1 },
    },
    get: () => undefined,
  }
  apply(ctx, Config({ enabled }))
  return st
}

function makeEntry(root: string, modName: string, state: number, disabled = false, group = false) {
  const baseUrl = pathToFileURL(join(root, 'index.js')).href
  return {
    options: { name: modName, group },
    disabled,
    fiber: { state },
    parent: { tree: { ctx: { baseUrl } } },
  }
}

function case1(root: string) {
  const entries = [
    makeEntry(root, 'pkg-b', FiberState.ACTIVE),
    makeEntry(root, '@scope/pkg-a/sub', FiberState.ACTIVE),
    makeEntry(root, '@scope/pkg-a', FiberState.ACTIVE),
    makeEntry(root, 'pkg-nover', FiberState.ACTIVE),
    makeEntry(root, './loose.js', FiberState.ACTIVE),
    makeEntry(root, 'cordis:builtin', FiberState.ACTIVE),
    makeEntry(root, 'pkg-b', FiberState.PENDING),
    makeEntry(root, 'pkg-disabled', FiberState.ACTIVE, true, false),
    makeEntry(root, 'pkg-group', FiberState.ACTIVE, false, true),
    makeEntry(root, 'pkg-bad', FiberState.ACTIVE),
  ]
  const st = makeHarness(root, true, entries)
  const res1 = st.contributor.prepare({ body: { messages: [] } })
  const res2 = st.contributor.prepare({ body: { messages: [] } })
  console.log(`TRACE|${JSON.stringify({
    case: 'case_1_collect_sort_and_dedup',
    step: 1,
    op: 'collect_sort_and_dedup',
    name,
    injectCount: inject.length,
    extKey: st.extKey,
    version: res1.value.version,
    packages: res1.value.packages,
    warnCount: st.warnCount,
    secondCount: res2.value.packages.length,
  })}`)
  console.log('CASE_PASS|case_1_collect_sort_and_dedup')
}

function case2(root: string) {
  const st = makeHarness(root, false, [])
  console.log(`TRACE|${JSON.stringify({
    case: 'case_2_disabled_skips_register',
    step: 1,
    op: 'disabled_skips_register',
    registered: typeof st.extKey === 'string',
  })}`)
  console.log('CASE_PASS|case_2_disabled_skips_register')
}

function case3(root: string) {
  const mk = (pkg: string) => {
    const full = join(root, 'node_modules', pkg, 'package.json')
    mkdirSync(join(full, '..'), { recursive: true })
    writeFileSync(full, JSON.stringify({ name: pkg, version: '1.0.0' }))
  }
  mk('@scope/pkg')
  mk('unscoped')
  const st = makeHarness(root, true, [
    makeEntry(root, '@scope/pkg/subpath', FiberState.ACTIVE),
    makeEntry(root, 'unscoped/sub', FiberState.ACTIVE),
    makeEntry(root, './loose.js', FiberState.ACTIVE),
    makeEntry(root, 'cordis:core', FiberState.ACTIVE),
  ])
  const pkgs = st.contributor.prepare({ body: { messages: [] } }).value.packages.map((p: any) => p.name)
  console.log(`TRACE|${JSON.stringify({
    case: 'case_3_bare_package_names',
    step: 1,
    op: 'bare_package_names',
    scoped: pkgs.includes('@scope/pkg') ? '@scope/pkg' : '',
    unscoped: pkgs.includes('unscoped') ? 'unscoped' : '',
    relIsUndef: !pkgs.includes('./loose.js'),
    colonIsUndef: !pkgs.includes('cordis:core'),
  })}`)
  console.log('CASE_PASS|case_3_bare_package_names')
}

const root = makeRoot()
try {
  case1(root)
  case2(root)
  case3(root)
  console.log('ALL_SPEC_PASS|3')
} finally {
  rmSync(root, { recursive: true, force: true })
}
