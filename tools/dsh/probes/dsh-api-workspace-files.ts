import { Context } from './rc/vendor/cordis/src/index.ts'
import { TypertRemoteService, remoteErrorOf, remoteMethods } from './rc/packages/typert/protocol/src/index.ts'
import { WorkspaceFiles, type Config, type WorkspaceFileScope } from './rc/packages/api/workspace-files/src/index.ts'
import { searchWorkspace } from './rc/packages/api/workspace-files/src/search.ts'

function emit(cid: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: cid, step, op, ...fields })}`)
}

async function errInfo(p: Promise<unknown>): Promise<Record<string, unknown>> {
  try {
    await p
    return { ok: true }
  } catch (e) {
    const re = remoteErrorOf(e)
    if (re) return { ok: false, code: re.code, message: re.message }
    return { ok: false, code: 'RAW', message: e instanceof Error ? e.message : String(e) }
  }
}

function makeScope(workspaceRoot = '/ws'): WorkspaceFileScope {
  return { sessionId: 's1' as never, workspaceRoot }
}

function makeSig(): AbortSignal {
  return new AbortController().signal
}

async function* chunksOf(items: string[]): AsyncIterable<string> {
  for (const x of items) yield x
}

function makeFakeFs(overrides: Record<string, unknown> = {}) {
  const entries = new Map<string, { type: string; size?: number; version: string; target?: string }>([
    ['/ws', { type: 'directory', version: 'v-root' }],
    ['/ws/a.txt', { type: 'file', size: 12, version: 'v1' }],
    ['/ws/bin.dat', { type: 'file', size: 6, version: 'vb' }],
    ['/ws/nul.txt', { type: 'file', size: 4, version: 'vn' }],
    ['/ws/sub', { type: 'directory', version: 'vs' }],
    ['/ws/link-dir', { type: 'symlink', version: 'vl', target: '/ws/sub' }],
    ['/ws/link-file', { type: 'symlink', version: 'vlf', target: '/ws/a.txt' }],
    ['/ws/link-out', { type: 'symlink', version: 'vlo', target: '/outside' }],
    ['/outside', { type: 'directory', version: 'vo' }],
    ['/ws/base/doc.md', { type: 'file', size: 5, version: 'vd' }],
    ['/ws/base/img.bin', { type: 'file', size: 4, version: 'vi' }],
  ])
  const norm = (p: string, cwd?: string): string => {
    const raw = p.startsWith('/') ? p : `${cwd ?? '/ws'}/${p}`
    const segs: string[] = []
    for (const seg of raw.split('/')) {
      if (!seg || seg === '.') continue
      if (seg === '..') segs.pop()
      else segs.push(seg)
    }
    return `/${segs.join('/')}`
  }
  const base = {
    resolve: async (p: string, opts?: { cwd?: string }) => {
      const n = norm(p, opts?.cwd)
      const e = entries.get(n)
      const real = e?.target ?? n
      return { targetKey: real, path: real }
    },
    lstat: async (p: string, opts?: { cwd?: string }) => {
      const n = norm(p, opts?.cwd)
      const e = entries.get(n)
      if (!e) return undefined
      return { type: e.type, size: e.size, version: e.version }
    },
    stat: async (t: { path: string }) => {
      const e = entries.get(t.path)
      if (!e) return undefined
      return { type: e.type, size: e.size, version: e.version }
    },
    contains: (root: { path: string }, target: { path: string }) =>
      target.path === root.path || target.path.startsWith(`${root.path}/`),
    processPath: (t: { path: string }) => t.path,
    fileUrl: (t: { path: string }) => `file://${t.path}`,
    listDir: async () => [
      { name: 'alpha.txt', type: 'file', size: 3 },
      { name: 'beta', type: 'directory' },
      { name: 'gamma.txt', type: 'file', size: 9 },
    ],
    streamText: async (t: { path: string }) => {
      if (t.path === '/ws/nul.txt') return chunksOf(['ab\0cd'])
      return chunksOf(['line1\nli', 'ne2\nline3\n'])
    },
    readByteRange: async (_t: unknown, range: { offset: number; length: number }) =>
      new Uint8Array([10, 20, 30, 40]).slice(0, range.length),
    readBytes: async (_t: unknown, _s: AbortSignal, limit: number) => {
      if (limit < 6) {
        const e = new Error('too big') as Error & { code: string }
        e.code = 'FS_TOO_LARGE'
        throw e
      }
      return new Uint8Array([1, 2, 3, 4, 5, 6])
    },
    watch: async (_t: unknown, _cb: (e?: Error) => void) => async () => undefined,
  }
  return { ...base, ...overrides }
}

function makeCtx(fsOverrides: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) {
  const ctx = new Context()
  const lookups = new Map<string, Record<string, unknown>>()
  ctx.provide('fs', makeFakeFs(fsOverrides) as never)
  ctx.provide('sandboxPolicy', { workspaceRoot: '/ws' } as never)
  ctx.provide('sessions', {
    get: (id: string) => id === 'live1' ? { header: { cwd: '/live-ws' } } : undefined,
  } as never)
  ctx.provide('typert', {
    lookups: { register: (name: string, desc: Record<string, unknown>) => { lookups.set(name, desc) } },
  } as never)
  for (const [k, v] of Object.entries(extra)) {
    ctx.provide(k as never, v as never)
  }
  return { ctx, lookups }
}

async function case1(): Promise<void> {
  const cid = 'case_1_read_stat_and_errors'
  const { ctx } = makeCtx()
  const svc = new WorkspaceFiles(ctx, {
    maxBytes: 12,
    maxFileBytes: 100,
    maxLines: 2,
    maxEntries: 2,
    search: { maxResults: 2, maxEntries: 10, graceMs: 100, timeoutMs: 500, stderrMaxBytes: 1024 },
  } as Config)
  const scope = makeScope()
  const page1 = await svc.read(scope, 'a.txt', { offset: 1, limit: 2 }, makeSig())
  const page2 = await svc.read(scope, 'a.txt', { offset: 3, limit: 2 }, makeSig())
  const st = await svc.stat(scope, 'a.txt', makeSig())
  emit(cid, 1, 'read_pages_and_stat', {
    p1Text: page1.text,
    p1Lines: page1.lines,
    p1Eof: page1.eof,
    p2Text: page2.text,
    p2Lines: page2.lines,
    p2Eof: page2.eof,
    statPath: st.absolutePath,
    statVer: st.version,
    statBytes: st.bytes,
  })

  const eEmpty = await errInfo(svc.read(scope, '', {}, makeSig()))
  const eMissing = await errInfo(svc.read(scope, 'nope.txt', {}, makeSig()))
  const eDir = await errInfo(svc.read(scope, 'sub', {}, makeSig()))
  const eSym = await errInfo(svc.read(scope, 'link-file', {}, makeSig()))
  const eLimit = await errInfo(svc.read(scope, 'a.txt', { limit: 3 }, makeSig()))
  const eBadOff = await errInfo(svc.read(scope, 'a.txt', { offset: 0 }, makeSig()))
  const eNul = await errInfo(svc.read(scope, 'nul.txt', {}, makeSig()))
  const eBig = await errInfo(svc.read(scope, 'a.txt', { offset: 1, limit: 2 }, makeSig())) // maxBytes 12 fits 'line1\nline2' (11)
  emit(cid, 2, 'read_error_gates', {
    emptyCode: eEmpty.code,
    missingCode: eMissing.code,
    dirCode: eDir.code,
    symCode: eSym.code,
    limitCode: eLimit.code,
    badOffCode: eBadOff.code,
    nulCode: eNul.code,
    bigOk: eBig.ok,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_read_bytes_and_base_file'
  const { ctx } = makeCtx()
  const svc = new WorkspaceFiles(ctx, {
    maxBytes: 4,
    maxFileBytes: 5,
    maxLines: 10,
    maxEntries: 10,
    search: { maxResults: 10, maxEntries: 10, graceMs: 100, timeoutMs: 500, stderrMaxBytes: 1024 },
  } as Config)
  const scope = makeScope()
  const r1 = await svc.readBytes(scope, 'bin.dat', { range: { offset: 2, length: 3 } }, makeSig())
  const r2 = await svc.readBytes(scope, 'img.bin', { baseFile: 'base/doc.md', range: { offset: 0, length: 2 } }, makeSig())
  emit(cid, 1, 'read_bytes_range_and_base', {
    r1Off: r1.offset,
    r1Len: r1.data.length,
    r1Eof: r1.eof,
    r2Path: r2.absolutePath,
    r2Len: r2.data.length,
    r2Eof: r2.eof,
  })

  const eFullTooBig = await errInfo(svc.readBytes(scope, 'bin.dat', {}, makeSig()))
  const eWinTooBig = await errInfo(svc.readBytes(scope, 'bin.dat', { range: { offset: 0, length: 5 } }, makeSig()))
  const eAbsBase = await errInfo(svc.readBytes(scope, '/abs.bin', { baseFile: 'base/doc.md' }, makeSig()))
  const eSchemeBase = await errInfo(svc.readBytes(scope, 'http://x/a', { baseFile: 'base/doc.md' }, makeSig()))
  const eSumOverflow = await errInfo(svc.readBytes(scope, 'bin.dat', { range: { offset: Number.MAX_SAFE_INTEGER, length: 1 } }, makeSig()))
  emit(cid, 2, 'read_bytes_caps_and_validation', {
    fullCode: eFullTooBig.code,
    winCode: eWinTooBig.code,
    absCode: eAbsBase.code,
    schemeCode: eSchemeBase.code,
    sumCode: eSumOverflow.code,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_list_symlink_and_scope_lookup'
  const { ctx, lookups } = makeCtx({}, {
    sessionPersistence: {
      stat: async (id: string) => id === 'stored1' ? { header: {} } : undefined,
    },
  })
  const svc = new WorkspaceFiles(ctx, {
    maxBytes: 100,
    maxFileBytes: 100,
    maxLines: 10,
    maxEntries: 2,
    search: { maxResults: 10, maxEntries: 10, graceMs: 100, timeoutMs: 500, stderrMaxBytes: 1024 },
  } as Config)
  const scope = makeScope()
  const lRoot = await svc.list(scope, '.', makeSig())
  const lSym = await svc.list(scope, 'link-dir', makeSig())
  emit(cid, 1, 'list_root_and_symlink', {
    rootPath: lRoot.path,
    rootCount: lRoot.entries.length,
    rootTrunc: lRoot.truncated,
    firstEntryName: lRoot.entries[0]?.name,
    symPath: lSym.path,
    symCount: lSym.entries.length,
  })

  const eFile = await errInfo(svc.list(scope, 'a.txt', makeSig()))
  const eSymFile = await errInfo(svc.list(scope, 'link-file', makeSig()))
  const eOut = await errInfo(svc.list(scope, 'link-out', makeSig()))
  const lookup = lookups.get('workspaceFileScope') as { resolve: (id: string) => Promise<WorkspaceFileScope | undefined>; wire: string; resource: string }
  const rLive = await lookup.resolve('live1')
  const rStored = await lookup.resolve('stored1')
  const rMiss = await lookup.resolve('miss')
  emit(cid, 2, 'list_errors_and_lookup', {
    fileCode: eFile.code,
    symFileCode: eSymFile.code,
    outCode: eOut.code,
    lookupWire: lookup.wire,
    lookupRes: lookup.resource,
    liveRoot: rLive?.workspaceRoot,
    storedRoot: rStored?.workspaceRoot,
    missUndef: rMiss === undefined,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case4(): Promise<void> {
  const cid = 'case_4_search_changes_and_descriptors'
  const { ctx } = makeCtx()
  const svc = new WorkspaceFiles(ctx, {
    maxBytes: 100,
    maxFileBytes: 100,
    maxLines: 10,
    maxEntries: 10,
    search: { maxResults: 10, maxEntries: 10, graceMs: 100, timeoutMs: 500, stderrMaxBytes: 1024 },
  } as Config)
  const scope = makeScope()
  const eBlank = await errInfo(svc.search(scope, { query: '   ', excludedPaths: [], includeHidden: false, respectGitignore: true }, makeSig()))
  const eNoSub = await errInfo(svc.search(scope, { query: 'foo', excludedPaths: [], includeHidden: false, respectGitignore: true }, makeSig()))
  const eTimeout = await errInfo(searchWorkspace(
    { spawn: async (o: { signal?: AbortSignal }) => await new Promise((_res, rej) => { o.signal?.addEventListener('abort', () => rej(o.signal?.reason), { once: true }) }) } as never,
    { cwd: '/ws', query: 'foo', excludedPaths: [], includeHidden: false, respectGitignore: true, maxResults: 10, maxEntries: 10, graceMs: 50, timeoutMs: 5, stderrMaxBytes: 1024 },
    makeSig(),
  ))
  const methods = remoteMethods(svc)
  emit(cid, 1, 'search_guards_and_descriptors', {
    isRemoteSvc: svc instanceof TypertRemoteService,
    blankCode: eBlank.code,
    noSubCode: eNoSub.code,
    timeoutCode: eTimeout.code,
    methodCount: methods.length,
    changesMode: methods.find(m => m.method === 'changes')?.mode,
  })

  const frames: Array<Record<string, unknown>> = []
  let triggerCb: ((e?: Error) => void) | undefined
  const { ctx: ctx2 } = makeCtx({
    watch: async (_t: unknown, cb: (e?: Error) => void) => {
      triggerCb = cb
      return async () => undefined
    },
  })
  const svc2 = new WorkspaceFiles(ctx2, {
    maxBytes: 100,
    maxFileBytes: 100,
    maxLines: 10,
    maxEntries: 10,
    search: { maxResults: 10, maxEntries: 10, graceMs: 100, timeoutMs: 500, stderrMaxBytes: 1024 },
  } as Config)
  const it = svc2.changes(scope, 'a.txt', makeSig())[Symbol.asyncIterator]()
  const f0 = await it.next()
  frames.push(f0.value as Record<string, unknown>)
  triggerCb!(undefined)
  const f1 = await it.next()
  frames.push(f1.value as Record<string, unknown>)
  await it.return?.(undefined)
  emit(cid, 2, 'changes_ready_and_invalidation', {
    k0: frames[0]?.kind,
    k1: frames[1]?.kind,
    chVer: (frames[1]?.change as Record<string, unknown>)?.version,
  })
  console.log(`CASE_PASS|${cid}`)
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
