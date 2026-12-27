// Upstream TS behavioral probe for PLAN-153 (`@deepseek-ai/dsh-plugin-market-index`).
import {
  MAX_INLINE_ICON_BYTES,
  MarketIndexError,
  marketInstallTarget,
  parseMarketIndex,
} from '@deepseek-ai/dsh-plugin-market-index'

const INDEX_URL = 'https://market.example/dsh/index.json'
const COMMIT = '3f9c2e1d8a4b6c0e7f1a2b3c4d5e6f708192a3b4'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function captureErr(fn: () => unknown): { name: string; path: string; msg: string } {
  try {
    fn()
    return { name: 'NONE', path: '', msg: '' }
  } catch (e) {
    if (e instanceof MarketIndexError) return { name: e.name, path: e.path, msg: e.message }
    return { name: (e as Error).name, path: '', msg: (e as Error).message }
  }
}

function case1(): void {
  const cid = 'case_1_parse_complete_and_order'
  const idx = parseMarketIndex({
    format: 1,
    title: { en: 'Example Market', zh: '示例市场' },
    description: 'Community bundles',
    extra: true,
    metadata: {
      categories: { productivity: { title: 'Productivity', extra: 1 } },
      labels: { official: { title: { en: 'Official', zh: '官方' } }, ui: { title: 'UI' } },
      sortKeys: { downloads: { title: 'Downloads', order: 'desc' } },
    },
    plugins: [
      {
        name: '@scope/dsh-foo',
        title: { en: 'Foo', 'zh-cn': '甲' },
        description: 'Does foo',
        icon: 'icons/foo.svg',
        author: 'Jane Doe',
        homepage: 'https://github.com/jane/dsh-foo#readme',
        repository: { url: 'https://github.com/jane/dsh-plugins', directory: 'packages/foo', type: 'git' },
        metadata: { category: 'productivity', keywords: ['review'], labels: ['official', 'ui'], sortKeys: { downloads: 12 }, extra: 1 },
        versions: [
          { version: '1.2.3-rc.1', publishTimestamp: 1, source: { type: 'npm' } },
          { version: '1.2.3', publishTimestamp: 1790476800, source: { type: 'npm', registry: 'https://registry.example/', note: 'x' }, engines: { dsh: '>=0.2.0', node: '>=22' } },
          { version: '1.10.0', publishTimestamp: 2, source: { type: 'npm' }, engines: {} },
        ],
      },
      {
        name: 'dsh-bar',
        icon: 'data:image/png;base64,iVBORw==',
        metadata: { category: null, keywords: null, labels: null, sortKeys: { downloads: null } },
        versions: [{
          version: '1.0.0-rc.1+build.5',
          publishTimestamp: 0,
          source: { type: 'git', url: 'https://gitlab.example/group/sub/repo', commit: COMMIT, path: 'packages/bar' },
        }],
      },
    ],
  }, INDEX_URL)

  emit(cid, 1, 'parsed_plugins_and_order', {
    maxInlineBytes: MAX_INLINE_ICON_BYTES,
    fooIcon: idx.plugins[0]?.icon,
    fooVersions: idx.plugins[0]?.versions.map(v => v.version),
    fooEngines: idx.plugins[0]?.versions[1]?.engines,
    barMeta: idx.plugins[1]?.metadata,
    barSource: idx.plugins[1]?.versions[0]?.source,
  })

  const rawProto = '{"format":1,"title":"T","metadata":{"labels":{"__proto__":{"title":"Proto"}},"sortKeys":{"__proto__":{"title":"P","order":"asc"}}},"plugins":[{"name":"a","versions":[{"version":"1.0.0","publishTimestamp":0,"source":{"type":"npm"}}],"metadata":{"labels":["__proto__"],"sortKeys":{"__proto__":0}}}]}'
  const protoIdx = parseMarketIndex(JSON.parse(rawProto), 'http://127.0.0.1:8080/index.json')
  emit(cid, 2, 'proto_keys_and_zero_sort', {
    labels: protoIdx.plugins[0]?.metadata.labels,
    sortEntries: Object.entries(protoIdx.plugins[0]?.metadata.sortKeys ?? {}),
  })
  console.log(`CASE_PASS|${cid}`)
}

function case2(): void {
  const cid = 'case_2_validation_errors'
  const baseDoc = (plugins: unknown[]) => ({
    format: 1,
    title: 'M',
    metadata: { labels: { official: { title: 'O' } }, sortKeys: { dl: { title: 'D', order: 'desc' } } },
    plugins,
  })
  const baseVer = (ov: Record<string, unknown>) => ({
    version: '1.2.3', publishTimestamp: 0, source: { type: 'npm' }, ...ov,
  })

  emit(cid, 1, 'root_and_version_errors', {
    relIndex: captureErr(() => parseMarketIndex({}, 'index.json')),
    badFormat: captureErr(() => parseMarketIndex({ format: 2, title: 'M', plugins: [] }, INDEX_URL)),
    noEn: captureErr(() => parseMarketIndex({ format: 1, title: { zh: '市场' }, plugins: [] }, INDEX_URL)),
    badSemver: captureErr(() => parseMarketIndex(baseDoc([{ name: 'a', versions: [baseVer({ version: 'v1.2.3' })] }]), INDEX_URL)),
    wsEngine: captureErr(() => parseMarketIndex(baseDoc([{ name: 'a', versions: [baseVer({ engines: { dsh: 'workspace:*' } })] }]), INDEX_URL)),
    badRange: captureErr(() => parseMarketIndex(baseDoc([{ name: 'a', versions: [baseVer({ engines: { dsh: 'broken' } })] }]), INDEX_URL)),
  })

  emit(cid, 2, 'git_icon_and_meta_errors', {
    nonCanonGit: captureErr(() => parseMarketIndex(baseDoc([{ name: 'a', versions: [baseVer({ source: { type: 'git', url: 'https://GitHub.com/o/r', commit: COMMIT } })] }]), INDEX_URL)),
    trailingQuery: captureErr(() => parseMarketIndex(baseDoc([{ name: 'a', versions: [baseVer({ source: { type: 'git', url: 'https://github.com/o/r?', commit: COMMIT } })] }]), INDEX_URL)),
    tarballGit: captureErr(() => parseMarketIndex(baseDoc([{ name: 'a', versions: [baseVer({ source: { type: 'git', url: 'https://example.com/o/r.tgz', commit: COMMIT } })] }]), INDEX_URL)),
    bigDataIcon: captureErr(() => parseMarketIndex(baseDoc([{ name: 'a', icon: `data:image/png;base64,${'A'.repeat(43692)}`, versions: [baseVer({})] }]), INDEX_URL)),
    fileOriginIcon: captureErr(() => parseMarketIndex(baseDoc([{ name: 'a', icon: 'a.png', versions: [baseVer({})] }]), 'file:///srv/index.json')),
    dupLabel: captureErr(() => parseMarketIndex(baseDoc([{ name: 'a', metadata: { labels: ['official', 'official'] }, versions: [baseVer({})] }]), INDEX_URL)),
  })
  console.log(`CASE_PASS|${cid}`)
}

function case3(): void {
  const cid = 'case_3_install_targets_and_origins'
  const localIdx = parseMarketIndex({
    format: 1,
    title: 'Local',
    plugins: [
      { name: 'a', icon: '/b.png', versions: [{ version: '1.0.0', publishTimestamp: 0, source: { type: 'npm' } }] },
      { name: 'b', icon: 'https://cdn.example/a.png', versions: [{ version: '1.0.0', publishTimestamp: 0, source: { type: 'npm' } }] },
    ],
  }, 'http://127.0.0.1:8080/index.json')
  emit(cid, 1, 'local_and_https_icons', {
    icons: localIdx.plugins.map(p => p.icon),
  })
  emit(cid, 2, 'install_targets', {
    npmDefault: marketInstallTarget('dsh-foo', { version: '1.2.3', source: { type: 'npm' } }),
    npmReg: marketInstallTarget('@s/dsh-foo', { version: '1.2.3', source: { type: 'npm', registry: 'https://r.example/' } }),
    gitRoot: marketInstallTarget('a', { version: '1.0.0', source: { type: 'git', url: 'https://github.com/o/r', commit: COMMIT } }),
    gitSubdir: marketInstallTarget('a', { version: '1.0.0', source: { type: 'git', url: 'https://gitlab.example/g/s/r.git', commit: COMMIT, path: 'packages/a' } }),
  })
  console.log(`CASE_PASS|${cid}`)
}

case1()
case2()
case3()
console.log('ALL_SPEC_PASS|3')
