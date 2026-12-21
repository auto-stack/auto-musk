import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import type { SessionHeader, SessionId } from '@deepseek-ai/dsh-session'
import {
  WorkspaceId,
  WorkspaceRegistry,
  realpathNormalize,
  workspaceDomainSpec,
} from '@deepseek-ai/dsh-workspace'
import {
  defaultWorkspaceTitle,
  fullyQualifiedWorkspacePath,
} from './rc/packages/workspace/workspace/src/paths.ts'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

function makeMemoryDomainFacility(initialGlobal?: Record<string, unknown>, initialTable?: Map<string, Record<string, unknown>>) {
  let globalVal: Record<string, unknown> = initialGlobal ? structuredClone(initialGlobal) : {
    initialized: false,
    workspaceIds: [],
    archivedSessionIds: [],
    pinnedSessionIds: [],
  }
  const rows = new Map<string, Record<string, unknown>>()
  if (initialTable) {
    for (const [k, v] of initialTable) rows.set(k, structuredClone(v))
  }
  let closed = false
  let failNextTablePut: Error | undefined
  const table = {
    get size() { return rows.size },
    get(k: string) {
      const v = rows.get(k)
      return v ? structuredClone(v) : undefined
    },
    entries() {
      const list: Array<[string, Record<string, unknown>]> = []
      for (const [k, v] of rows.entries()) list.push([k, structuredClone(v)])
      return list[Symbol.iterator]()
    },
    keys() {
      return [...rows.keys()][Symbol.iterator]()
    },
    async put(k: string, v: Record<string, unknown>) {
      if (failNextTablePut) {
        const e = failNextTablePut
        failNextTablePut = undefined
        throw e
      }
      rows.set(k, structuredClone(v))
    },
    async update(k: string, fn: (cur: Record<string, unknown>) => Record<string, unknown>) {
      const cur = rows.get(k)
      if (!cur) throw new Error(`missing row ${k}`)
      const next = fn(structuredClone(cur))
      rows.set(k, structuredClone(next))
      return structuredClone(next)
    },
    async delete(k: string) {
      rows.delete(k)
    },
  }
  const global = {
    get() { return structuredClone(globalVal) },
    async set(next: Record<string, unknown>) { globalVal = structuredClone(next) },
  }
  const domain = {
    global,
    table(_name: string) { return table },
    async close() { closed = true },
  }
  const facility = {
    async open(spec: { name: string }) {
      if (spec.name !== workspaceDomainSpec.name) throw new Error(`unexpected domain ${spec.name}`)
      return domain
    },
  }
  return {
    facility,
    rows,
    getGlobal: () => structuredClone(globalVal),
    isClosed: () => closed,
    setFailNextPut: (e: Error) => { failNextTablePut = e },
  }
}

async function makeJunctionOrSymlink(target: string, alias: string): Promise<void> {
  if (process.platform === 'win32') {
    await symlink(target, alias, 'junction')
  } else {
    await symlink(target, alias)
  }
}

function errName(e: unknown): string {
  return e instanceof Error ? e.name : 'non-error'
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_paths_and_status'
  const base = await mkdtemp(join(tmpdir(), 'dsh-ws-p1-'))
  try {
    const dirA = join(base, 'proj-a')
    await mkdir(dirA)
    const fileF = join(base, 'file.txt')
    await writeFile(fileF, 'x')
    const alias = join(base, 'proj-a-link')
    await makeJunctionOrSymlink(dirA, alias)
    const missing = join(base, 'does-not-exist')

    const canonA = await realpath(dirA)
    const rpAlias = await realpathNormalize(alias)
    let relErrName = ''
    try {
      await realpathNormalize('relative/path')
    } catch (e) {
      relErrName = errName(e)
    }
    let missErrCode = ''
    try {
      await realpathNormalize(missing)
    } catch (e) {
      missErrCode = (e as NodeJS.ErrnoException).code ?? ''
    }
    trace(c, 1, 'path_predicates_and_realpath', {
      posixAbs: fullyQualifiedWorkspacePath('/a/b', 'posix'),
      posixRel: fullyQualifiedWorkspacePath('a/b', 'posix'),
      winDriveRoot: fullyQualifiedWorkspacePath('C:\\', 'win32'),
      winDriveAbs: fullyQualifiedWorkspacePath('C:\\work', 'win32'),
      winUnc: fullyQualifiedWorkspacePath('\\\\server\\share', 'win32'),
      winDriveRel: fullyQualifiedWorkspacePath('C:work', 'win32'),
      winRootRel: fullyQualifiedWorkspacePath('\\work', 'win32'),
      titlePosixRoot: defaultWorkspaceTitle('/', 'posix'),
      titlePosixDir: defaultWorkspaceTitle('/tmp/work/', 'posix'),
      titleWinRoot: defaultWorkspaceTitle('C:\\', 'win32'),
      titleWinDir: defaultWorkspaceTitle('C:\\work', 'win32'),
      titleWinUnc: defaultWorkspaceTitle('\\\\server\\share', 'win32'),
      aliasMatchesCanon: rpAlias === canonA,
      relErrName,
      missErrCode,
    })

    const ctx = new Context()
    const dom = makeMemoryDomainFacility()
    ctx.provide('storageDomain', dom.facility)
    ctx.provide('sessionPersistence', { async list() { return [] } })
    const reg = new WorkspaceRegistry(ctx)
    await (reg as unknown as { [Symbol.for('cordis.init')]?: () => Promise<void> })[Symbol.for('cordis.init')]?.()
    const ws = await reg.create(dirA)
    const stOk = await ws.status()
    await rm(dirA, { recursive: true, force: true })
    const stMiss = await ws.status()
    trace(c, 2, 'workspace_status_and_file_reject', {
      stOk,
      stMiss,
      defaultTitle: ws.title,
      fileRejected: await reg.create(fileF).then(() => false, () => true),
    })
    await ctx.fiber.dispose()
  } finally {
    await rm(base, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_bootstrap_create_order_and_delete'
  const base = await mkdtemp(join(tmpdir(), 'dsh-ws-p2-'))
  try {
    const dirA = join(base, 'alpha')
    const dirB = join(base, 'beta')
    const dirC = join(base, 'gamma')
    await mkdir(dirA)
    await mkdir(dirB)
    await mkdir(dirC)
    const aliasA = join(base, 'alpha-alias')
    await makeJunctionOrSymlink(dirA, aliasA)

    const headers: SessionHeader[] = [
      { id: 's-1' as SessionId, cwd: dirA, createdAt: 100 } as SessionHeader,
      { id: 's-2' as SessionId, cwd: aliasA, createdAt: 300 } as SessionHeader,
      { id: 's-3' as SessionId, cwd: dirB, createdAt: 200 } as SessionHeader,
    ]
    const ctx = new Context()
    const dom = makeMemoryDomainFacility()
    ctx.provide('storageDomain', dom.facility)
    ctx.provide('sessionPersistence', { async list() { return headers.map(header => ({ header })) } })
    const reg = new WorkspaceRegistry(ctx)
    await (reg as unknown as { [Symbol.for('cordis.init')]?: () => Promise<void> })[Symbol.for('cordis.init')]?.()
    const bootList = reg.list().map(w => ({ title: w.title, sessionIds: [...w.sessionIds] }))
    const wsC = await reg.create(dirC)
    const wsAReuse = await reg.create(aliasA, 'ShouldNotRetitle')
    await wsC.setTitle('Gamma Renamed')
    trace(c, 1, 'bootstrap_and_create_reuse', {
      bootList,
      afterCreateTitles: reg.list().map(w => w.title),
      reusedTitle: wsAReuse.title,
      sameRef: wsAReuse.id === reg.list().find(w => w.title === 'alpha')?.id,
    })

    const ids0 = reg.list().map(w => w.id)
    await reg.insertBefore(ids0[2]!, ids0[0]!)
    const reorderedTitles = reg.list().map(w => w.title)
    let badOrderErr = ''
    try {
      await reg.insertBefore(WorkspaceId('no-such-ws'))
    } catch (e) {
      badOrderErr = errName(e)
    }
    const delTrue = await reg.delete(wsC.id)
    const delFalse = await reg.delete(wsC.id)
    trace(c, 2, 'reorder_and_delete', {
      reorderedTitles,
      badOrderErr,
      delTrue,
      delFalse,
      remainingTitles: reg.list().map(w => w.title),
      resolvedExists: (await reg.resolveByPath(aliasA))?.title ?? null,
    })
    await ctx.fiber.dispose()
  } finally {
    await rm(base, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_sessions_and_default_workspace'
  const base = await mkdtemp(join(tmpdir(), 'dsh-ws-p3-'))
  try {
    const dirW = join(base, 'work')
    const dirOther = join(base, 'other')
    const targetDef = join(base, 'real-default')
    const linkDef = join(base, 'DefaultAlias')
    await mkdir(dirW)
    await mkdir(dirOther)
    await mkdir(targetDef)
    await makeJunctionOrSymlink(targetDef, linkDef)

    const liveSessions: Array<{ header: SessionHeader }> = []
    const ctx = new Context()
    const dom = makeMemoryDomainFacility()
    ctx.provide('storageDomain', dom.facility)
    ctx.provide('sessions', {
      list() { return liveSessions },
      get(id: string) { return liveSessions.find(s => s.header.id === id) },
    })
    ctx.provide('sessionPersistence', { async list() { return [] } })
    const reg = new WorkspaceRegistry(ctx)
    await (reg as unknown as { [Symbol.for('cordis.init')]?: () => Promise<void> })[Symbol.for('cordis.init')]?.()

    const defWs = await reg.initializeDefault(async () => linkDef)
    const defTitle = defWs?.title ?? null
    const defAgain = await reg.initializeDefault(async () => dirOther)

    const ws = await reg.create(dirW)
    liveSessions.push(
      { header: { id: 'a' as SessionId, cwd: dirW, createdAt: 1 } as SessionHeader },
      { header: { id: 'b' as SessionId, cwd: dirW, createdAt: 2 } as SessionHeader },
      { header: { id: 'bad' as SessionId, cwd: dirOther, createdAt: 3 } as SessionHeader },
    )
    await ws.attachSession('a' as SessionId)
    await ws.attachSession('b' as SessionId)
    await ws.attachSession('a' as SessionId)
    const afterAttach = [...ws.sessionIds]
    const mismatchRejected = await ws.attachSession('bad' as SessionId).then(() => false, () => true)
    trace(c, 1, 'default_symlink_and_attach', {
      defTitle,
      defReusedSameId: defAgain?.id === defWs?.id,
      afterAttach,
      mismatchRejected,
    })

    await ws.insertSessionBefore('a' as SessionId, 'b' as SessionId)
    const movedOrder = [...ws.sessionIds]
    let moveErr = ''
    try {
      await ws.insertSessionBefore('nope' as SessionId)
    } catch (e) {
      moveErr = errName(e)
    }
    await ws.detachSession('b' as SessionId)
    await ws.detachSession('b' as SessionId)
    trace(c, 2, 'move_and_detach', {
      movedOrder,
      moveErr,
      afterDetach: [...ws.sessionIds],
    })
    await ctx.fiber.dispose()
  } finally {
    await rm(base, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_archive_pin_and_recovery'
  const base = await mkdtemp(join(tmpdir(), 'dsh-ws-p4-'))
  try {
    const dirA = join(base, 'ws-a')
    await mkdir(dirA)
    const orphanId = 'orphan-ws'
    const dom = makeMemoryDomainFacility(
      {
        initialized: true,
        workspaceIds: [],
        archivedSessionIds: [],
        pinnedSessionIds: [],
        pendingMutation: { operation: 'create', workspaceId: orphanId },
      },
      new Map([[orphanId, { path: dirA, title: 'orphan', sessionIds: [], createdAt: '2024-01-01T00:00:00.000Z', updatedAt: '2024-01-01T00:00:00.000Z' }]]),
    )
    const ctx = new Context()
    ctx.provide('storageDomain', dom.facility)
    ctx.provide('sessionPersistence', {
      async list() {
        return [{ header: { id: 's1' as SessionId, cwd: dirA, createdAt: 10 } as SessionHeader }]
      },
    })
    let busy = true
    let stopped: string[] = []
    ctx.on('workspace/session-activity', async (_req, next) => {
      const rest = await next()
      return busy ? [{ kind: 'turn' as never }, ...rest] : rest
    })
    ctx.on('workspace/session-stop', async ({ sessionId }) => {
      stopped.push(sessionId)
    })
    const reg = new WorkspaceRegistry(ctx)
    await (reg as unknown as { [Symbol.for('cordis.init')]?: () => Promise<void> })[Symbol.for('cordis.init')]?.()
    const recoveredPending = dom.getGlobal().pendingMutation === undefined && !dom.rows.has(orphanId)

    let unkErr = ''
    try {
      await reg.pinSession('missing' as SessionId)
    } catch (e) {
      unkErr = errName(e)
    }
    await reg.pinSession('s1' as SessionId)
    await reg.pinSession('s1' as SessionId)
    let activeErr = ''
    try {
      await reg.archiveSession('s1' as SessionId)
    } catch (e) {
      activeErr = errName(e)
    }
    trace(c, 1, 'recovery_pin_and_active_refusal', {
      recoveredPending,
      unkErr,
      pinnedBeforeArchive: [...reg.pinnedSessionIds],
      activeErr,
    })

    await reg.archiveSession('s1' as SessionId, { stopActivity: true })
    let pinArchErr = ''
    try {
      await reg.pinSession('s1' as SessionId)
    } catch (e) {
      pinArchErr = errName(e)
    }
    const afterArch = {
      archived: [...reg.archivedSessionIds],
      pinned: [...reg.pinnedSessionIds],
      stopped,
      pinArchErr,
    }
    await reg.unarchiveSession('s1' as SessionId)
    await reg.unpinSession('s1' as SessionId)
    await ctx.fiber.dispose()

    // Verify headerless partial records sort by Date.parse(createdAt) newest-first during bootstrap.
    const partOld = join(base, 'part-old')
    const partNew = join(base, 'part-new')
    await mkdir(partOld)
    await mkdir(partNew)
    const pdom = makeMemoryDomainFacility(
      {
        initialized: false,
        workspaceIds: ['p-old', 'p-new'],
        archivedSessionIds: [],
        pinnedSessionIds: [],
      },
      new Map([
        ['p-old', { path: partOld, title: 'part-old', sessionIds: [], createdAt: '2025-02-01T00:00:00.000Z', updatedAt: '2025-02-01T00:00:00.000Z' }],
        ['p-new', { path: partNew, title: 'part-new', sessionIds: [], createdAt: '2026-07-24T00:00:00.000Z', updatedAt: '2026-07-24T00:00:00.000Z' }],
      ]),
    )
    const pctx = new Context()
    pctx.provide('storageDomain', pdom.facility)
    pctx.provide('sessionPersistence', { async list() { return [] } })
    const preg = new WorkspaceRegistry(pctx)
    await (preg as unknown as { [Symbol.for('cordis.init')]?: () => Promise<void> })[Symbol.for('cordis.init')]?.()
    const partialOrder = preg.list().map(w => w.title)
    await pctx.fiber.dispose()

    trace(c, 2, 'archive_stop_and_unarchive', {
      ...afterArch,
      archivedAfterUnarch: [...reg.archivedSessionIds],
      partialOrder,
    })
  } finally {
    await rm(base, { recursive: true, force: true })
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
