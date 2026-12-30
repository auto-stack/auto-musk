import { Context, Service } from './rc/vendor/cordis/src/index.ts'
import { TypertRemoteService, remoteErrorOf, remoteMethods } from './rc/packages/typert/protocol/src/index.ts'
import { DirectoryPickerError } from './rc/packages/host/directory-picker/src/index.ts'
import {
  WorkspaceActiveSessionError,
  WorkspaceArchivedSessionPinError,
  WorkspaceId,
  WorkspaceMoveInvalidError,
  WorkspaceOrderInvalidError,
  WorkspaceUnknownSessionError,
} from './rc/packages/workspace/workspace/src/index.ts'
import {
  DEFAULT_WORKSPACE_DIRECTORY,
  workspaceDisplayTitle,
} from './rc/packages/api/workspace-controller/src/default-workspace.ts'
import {
  defaultWorkspaceDirectory,
  validateDocumentsDirectory,
} from './rc/packages/api/workspace-controller/src/default-directory.ts'
import { DirectoryPickerController } from './rc/packages/api/workspace-controller/src/directory-picker.ts'
import WorkspaceController from './rc/packages/api/workspace-controller/src/index.ts'

function emit(cid: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: cid, step, op, ...fields })}`)
}

async function flush(): Promise<void> {
  for (let i = 0; i < 16; i += 1) await Promise.resolve()
}

function errInfo(err: unknown): { code: string; message: string } {
  const re = remoteErrorOf(err)
  if (re !== undefined) return { code: re.code, message: re.message }
  return { code: '', message: err instanceof Error ? err.message : String(err) }
}

async function captureErr(p: Promise<unknown>): Promise<{ code: string; message: string; hasIssues?: boolean }> {
  try {
    await p
    return { code: 'NO_ERROR', message: '' }
  } catch (e) {
    const re = remoteErrorOf(e)
    if (re !== undefined) {
      const hasIssues = Array.isArray((re.details as Record<string, unknown>)?.issues)
      return hasIssues ? { code: re.code, message: re.message, hasIssues: true } : { code: re.code, message: re.message }
    }
    return { code: '', message: e instanceof Error ? e.message : String(e) }
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_default_directory_and_workspace_naming'
  const badWin1 = (() => { try { return validateDocumentsDirectory('\\rooted', 'win32') } catch (e) { return (e as Error).message } })()
  const badWin2 = (() => { try { return validateDocumentsDirectory('C:relative', 'win32') } catch (e) { return (e as Error).message } })()
  const badPosix = (() => { try { return validateDocumentsDirectory('relative', 'linux') } catch (e) { return (e as Error).message } })()
  emit(cid, 1, 'naming_and_validation', {
    defaultDir: DEFAULT_WORKSPACE_DIRECTORY,
    titleAuto: workspaceDisplayTitle(DEFAULT_WORKSPACE_DIRECTORY, 'Default'),
    titleCustom: workspaceDisplayTitle('my-proj', 'Default'),
    uncNorm: validateDocumentsDirectory('\\\\server\\share\\Documents', 'win32'),
    badWin1,
    badWin2,
    badPosix,
  })

  const seenCmds: string[] = []
  const mkRun = (stdout: string) => async (cmd: string) => {
    seenCmds.push(cmd)
    return { stdout, stderr: '' }
  }
  const sig = new AbortController().signal
  const darwinDir = await defaultWorkspaceDirectory(undefined, sig, { platform: 'darwin', run: mkRun('/Users/a/文档/\n') })
  const winDir = await defaultWorkspaceDirectory(undefined, sig, { platform: 'win32', run: mkRun('D:\\Redirected Docs\r\n') })
  const linuxDir = await defaultWorkspaceDirectory(undefined, sig, { platform: 'linux', home: '/home/a', run: mkRun('/home/a/My Docs\n') })
  const overrideCountBefore = seenCmds.length
  const overrideDir = await defaultWorkspaceDirectory('/documents', sig, { platform: 'linux', run: mkRun('/unused\n') })
  const overrideCalledRun = seenCmds.length !== overrideCountBefore
  const xdgHomeErr = await captureErr(defaultWorkspaceDirectory(undefined, sig, { platform: 'linux', home: '/home/a', run: mkRun('/home/a\n') }))
  const emptyErr = await captureErr(defaultWorkspaceDirectory(undefined, sig, { platform: 'linux', home: '/home/a', run: mkRun('\r\n') }))
  const freebsdErr = await captureErr(defaultWorkspaceDirectory(undefined, sig, { platform: 'freebsd' }))
  emit(cid, 2, 'default_dir_resolution', {
    darwinDir,
    winDir,
    linuxDir,
    overrideDir,
    overrideCalledRun,
    seenCmds: seenCmds.slice(0, 3),
    xdgHomeMsg: xdgHomeErr.message,
    emptyMsg: emptyErr.message,
    freebsdMsg: freebsdErr.message,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_directory_picker_controller'
  let cap: Record<string, unknown> = {
    kind: 'native',
    pick: async () => '/tmp/project',
  }
  const ctx = new Context()
  ctx.provide('directoryPicker', { capability: () => cap } as never)
  const dp = new DirectoryPickerController(ctx)
  const sig = new AbortController().signal
  const picked = await dp.pick(sig)
  cap = { kind: 'native', pick: async () => null }
  const cancelledPick = await dp.pick(sig)

  const ac = new AbortController()
  cap = {
    kind: 'native',
    pick: (s: AbortSignal) => new Promise((_res, rej) => {
      s.addEventListener('abort', () => rej(new Error('aborted')), { once: true })
    }),
  }
  const pendingPick = captureErr(dp.pick(ac.signal))
  ac.abort()
  const abortedRes = await pendingPick
  const listOnNative = await captureErr(dp.list(undefined, sig))
  const createOnNative = await captureErr(dp.createDirectory('/x', 'y'))
  emit(cid, 1, 'picker_metadata_and_native', {
    inject: DirectoryPickerController.inject,
    isTrs: dp instanceof TypertRemoteService,
    isService: dp instanceof Service,
    remoteMethods: remoteMethods(dp),
    picked,
    cancelledPick,
    abortedCode: abortedRes.code,
    listOnNativeCode: listOnNative.code,
    createOnNativeCode: createOnNative.code,
  })

  let createCalls = 0
  cap = {
    kind: 'browse',
    list: async (p: string | undefined) => {
      if (p === '/denied') throw new DirectoryPickerError('directory-unreadable', '/denied', 'cannot list /denied')
      const target = p ?? '/home/user'
      return { path: target, home: '/home/user', crumbs: [{ name: '/', path: '/', hidden: false }], entries: [], truncated: false }
    },
    createDirectory: async (p: string, name: string) => {
      createCalls += 1
      if (name === 'taken') throw new DirectoryPickerError('directory-exists', `${p}/${name}`, 'already exists')
      if (name === 'unwritable') throw new Error('disk detached')
      return `${p}/${name}`
    },
  }
  const listed = await dp.list(undefined, sig)
  const denied = await captureErr(dp.list('/denied', sig))
  const pickOnBrowse = await captureErr(dp.pick(sig))
  const invalidResults = []
  for (const nm of ['', ' ', '.', '..', 'a/b', 'a\\b']) {
    invalidResults.push(await captureErr(dp.createDirectory('/home/user', nm)))
  }
  const callsAfterInvalid = createCalls
  const fresh = await dp.createDirectory('/home/user', 'fresh')
  const taken = await captureErr(dp.createDirectory('/home/user', 'taken'))
  const unwritable = await captureErr(dp.createDirectory('/home/user', 'unwritable'))
  emit(cid, 2, 'picker_browse_and_validation', {
    listedPath: listed.path,
    deniedCode: denied.code,
    pickOnBrowseCode: pickOnBrowse.code,
    invalidCodes: invalidResults.map(r => r.code),
    invalidHasIssues: invalidResults.every(r => r.hasIssues === true),
    callsAfterInvalid,
    fresh,
    takenCode: taken.code,
    unwritableCode: unwritable.code,
  })
  console.log(`CASE_PASS|${cid}`)
}

function makeFakeRegistry() {
  const rows: Array<{
    id: string
    path: string
    title: string
    sessionIds: string[]
    createdAt: string
    updatedAt: string
    setTitle: (t: string) => Promise<void>
    insertSessionBefore: (sid: string, bsid?: string) => Promise<void>
  }> = []
  let archived: string[] = []
  let pinned: string[] = []
  let initNext: unknown = undefined

  const makeRow = (id: string, path: string, title: string, sids: string[] = []) => {
    const row = {
      id,
      path,
      title,
      sessionIds: [...sids],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      async setTitle(t: string) {
        row.title = t
      },
      async insertSessionBefore(sid: string, bsid?: string) {
        if (!row.sessionIds.includes(sid) || (bsid !== undefined && !row.sessionIds.includes(bsid))) {
          throw new WorkspaceMoveInvalidError(`invalid move ${sid}`)
        }
        row.sessionIds = row.sessionIds.filter(x => x !== sid)
        if (bsid === undefined) row.sessionIds.push(sid)
        else row.sessionIds.splice(row.sessionIds.indexOf(bsid), 0, sid)
      },
    }
    return row
  }

  const reg = {
    list: () => rows,
    get: (id: string) => rows.find(r => r.id === id),
    get archivedSessionIds() { return archived },
    get pinnedSessionIds() { return pinned },
    async resolveByPath(p: string) { return rows.find(r => r.path === p) },
    async create(p: string) {
      if (p === '/bad') throw new Error('missing dir')
      const r = makeRow(`w${rows.length + 1}`, p, p.split('/').pop() || 'ws', [])
      rows.push(r)
      return r
    },
    async delete(id: string) {
      const idx = rows.findIndex(r => r.id === id)
      if (idx < 0) return false
      rows.splice(idx, 1)
      return true
    },
    async insertBefore(id: string, bid?: string) {
      const idx = rows.findIndex(r => r.id === id)
      if (idx < 0) throw new WorkspaceOrderInvalidError(WorkspaceId(id))
      const [item] = rows.splice(idx, 1)
      if (bid === undefined) rows.push(item!)
      else rows.splice(rows.findIndex(r => r.id === bid), 0, item!)
      return rows.map(r => r.id)
    },
    async archiveSession(sid: string, opts?: { stopActivity?: boolean }) {
      if (sid === 's-unknown') throw new WorkspaceUnknownSessionError(sid as never, 'archive')
      if (sid === 's-active' && opts?.stopActivity !== true) {
        throw new WorkspaceActiveSessionError(sid as never, [{ kind: 'turn', sessionId: sid as never }] as never)
      }
      if (!archived.includes(sid)) archived = [...archived, sid]
    },
    async unarchiveSession(sid: string) {
      archived = archived.filter(x => x !== sid)
    },
    async pinSession(sid: string) {
      if (sid === 's-unknown') throw new WorkspaceUnknownSessionError(sid as never, 'pin')
      if (archived.includes(sid)) throw new WorkspaceArchivedSessionPinError(sid as never)
      pinned = [sid, ...pinned.filter(x => x !== sid)]
    },
    async unpinSession(sid: string) {
      pinned = pinned.filter(x => x !== sid)
    },
    async initializeDefault(resolveDir: () => Promise<string>) {
      if (initNext === 'skip') return undefined
      const dir = await resolveDir()
      const r = makeRow('w-def', dir, DEFAULT_WORKSPACE_DIRECTORY, [])
      rows.push(r)
      return r
    },
  }
  return {
    reg,
    addSeed: (id: string, p: string, t: string, sids: string[]) => rows.push(makeRow(id, p, t, sids)),
    setInitSkip: (v: boolean) => { initNext = v ? 'skip' : undefined },
  }
}

async function case3(): Promise<void> {
  const cid = 'case_3_workspace_commands_and_metadata'
  const fake = makeFakeRegistry()
  const registered: Array<{ name: string; field: string }> = []
  let mountedPicker = false
  const ctx = new Context()
  ctx.provide('remoteAccess', { allows: () => true } as never)
  ctx.provide('typert', { resources: { register: (name: string, spec: { field: string }) => registered.push({ name, field: spec.field }) } } as never)
  ctx.provide('workspaceRegistry', fake.reg as never)
  const origPlugin = ctx.plugin.bind(ctx)
  ctx.plugin = ((p: unknown, ...rest: unknown[]) => {
    if (p === DirectoryPickerController) { mountedPicker = true; return {} as never }
    return (origPlugin as (...a: unknown[]) => unknown)(p, ...rest)
  }) as typeof ctx.plugin
  const docsDir = process.platform === 'win32' ? 'C:\\docs' : '/docs'
  const ctrl = new WorkspaceController(ctx, { documentsDirectory: docsDir })

  const c1 = await ctrl.create({ path: '/proj/alpha' })
  const c2 = await ctrl.create({ path: '/proj/alpha' })
  const c3 = await ctrl.create({ path: '/proj/beta' })
  const badCreate = await captureErr(ctrl.create({ path: '/bad' }))
  const blankRename = await captureErr(ctrl.rename({ workspaceId: WorkspaceId('w1'), title: '   ' }))
  const conflictRename = await captureErr(ctrl.rename({ workspaceId: WorkspaceId('w2'), title: 'alpha' }))
  const renamed = await ctrl.rename({ workspaceId: WorkspaceId('w2'), title: 'beta-2' })
  const delOk = await ctrl.delete({ workspaceId: WorkspaceId('w2') })
  const delMissing = await captureErr(ctrl.delete({ workspaceId: WorkspaceId('w2') }))
  emit(cid, 1, 'controller_metadata_and_commands', {
    inject: WorkspaceController.inject,
    isTrs: ctrl instanceof TypertRemoteService,
    isService: ctrl instanceof Service,
    remoteMethods: remoteMethods(ctrl),
    registered,
    mountedPicker,
    c1Created: c1.created,
    c2Created: c2.created,
    c3Id: c3.workspace.workspaceId,
    badCreateCode: badCreate.code,
    blankRenameCode: blankRename.code,
    conflictRenameCode: conflictRename.code,
    renamedTitle: renamed.workspace.title,
    delOk: delOk.deleted,
    delMissingCode: delMissing.code,
  })

  fake.addSeed('ws1', '/proj/s1', 's1', ['a', 'b'])
  const orderErr = await captureErr(ctrl.insertBefore({ workspaceId: WorkspaceId('nope') }))
  const moveErr = await captureErr(ctrl.insertSessionBefore({ workspaceId: WorkspaceId('ws1'), sessionId: 'z' as never }))
  const moved = await ctrl.insertSessionBefore({ workspaceId: WorkspaceId('ws1'), sessionId: 'b' as never, beforeSessionId: 'a' as never })
  const archUnk = await captureErr(ctrl.archiveSession({ sessionId: 's-unknown' as never }))
  const archAct = await captureErr(ctrl.archiveSession({ sessionId: 's-active' as never }))
  const archOk = await ctrl.archiveSession({ sessionId: 's-active' as never, stopActivity: true })
  const pinArch = await captureErr(ctrl.pinSession({ sessionId: 's-active' as never }))
  const pinOk = await ctrl.pinSession({ sessionId: 'a' as never })
  const unpinOk = await ctrl.unpinSession({ sessionId: 'a' as never })
  const initOk = await ctrl.initializeDefault(new AbortController().signal)
  fake.setInitSkip(true)
  const initSkip = await ctrl.initializeDefault(new AbortController().signal)
  emit(cid, 2, 'order_archive_pin_errors', {
    orderErrCode: orderErr.code,
    moveErrCode: moveErr.code,
    movedSids: moved.workspace.sessionIds,
    archUnkCode: archUnk.code,
    archActCode: archAct.code,
    archivedIds: archOk.archivedSessionIds,
    pinArchCode: pinArch.code,
    pinnedIds: pinOk.pinnedSessionIds,
    unpinnedIds: unpinOk.pinnedSessionIds,
    initPath: initOk?.workspace.path ?? null,
    initSkipped: initSkip === undefined,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case4(): Promise<void> {
  const cid = 'case_4_workspace_feed_and_access_filter'
  const fake = makeFakeRegistry()
  fake.addSeed('w1', '/p/1', 'one', ['s1', 's2'])
  let allowW1 = true
  let allowW2 = false
  let allowS2 = false
  const ctx = new Context()
  ctx.provide('remoteAccess', {
    allows: (r: { kind: string; id: string }) => {
      if (r.kind === 'workspace') return r.id === 'w1' ? allowW1 : allowW2
      if (r.kind === 'session') return r.id === 's2' ? allowS2 : true
      return false
    },
  } as never)
  ctx.provide('typert', { resources: { register: () => undefined } } as never)
  ctx.provide('workspaceRegistry', fake.reg as never)
  const origPlugin = ctx.plugin.bind(ctx)
  ctx.plugin = (() => ({} as never)) as typeof ctx.plugin
  const docsDir = process.platform === 'win32' ? 'C:\\docs' : '/docs'
  const ctrl = new WorkspaceController(ctx, { documentsDirectory: docsDir })

  const ac = new AbortController()
  const it = ctrl.follow(ac.signal)[Symbol.asyncIterator]()
  const b0 = await it.next()
  // Add w2 via domain/changed (hidden from non-owner)
  fake.addSeed('w2', '/p/2', 'two', ['s3'])
  ctx.emit('domain/changed', {
    domain: 'workspace',
    table: '',
    operation: 'put',
    value: { initialized: true, workspaceIds: ['w1', 'w2'], archivedSessionIds: ['s2'], pinnedSessionIds: ['s1', 's2'] },
  })
  // Unrelated domain ignored
  ctx.emit('domain/changed', { domain: 'other', table: '', operation: 'put', value: {} })
  // Upsert w2 (still hidden), remove w2 (undelivered -> suppressed), upsert w1 (visible)
  const fOrder = await it.next()
  const fArch = await it.next()
  const fPin = await it.next()
  ctx.emit('domain/changed', {
    domain: 'workspace',
    table: 'workspaces',
    key: 'w2',
    operation: 'deleted',
  })
  ctx.emit('domain/changed', {
    domain: 'workspace',
    table: 'workspaces',
    key: 'w1',
    operation: 'put',
    value: { path: '/p/1', title: 'one-updated', sessionIds: ['s1', 's2'], createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z' },
  })
  const fUpsert = await it.next()
  emit(cid, 1, 'feed_baseline_and_increments', {
    baselineItems: b0.done ? [] : (b0.value as { value: { items: Array<{ workspaceId: string; sessionIds: string[] }> } }).value.items.map(x => ({ id: x.workspaceId, sids: x.sessionIds })),
    orderFrame: fOrder.done ? null : fOrder.value,
    archFrame: fArch.done ? null : fArch.value,
    pinFrame: fPin.done ? null : fPin.value,
    upsertTitle: fUpsert.done ? '' : (fUpsert.value as { workspace: { title: string } }).workspace.title,
  })

  // Now revoke w1 -> next upsert must emit `replace` (not `remove`)
  allowW1 = false
  allowW2 = true
  ctx.emit('domain/changed', {
    domain: 'workspace',
    table: 'workspaces',
    key: 'w1',
    operation: 'put',
    value: { path: '/p/1', title: 'one-revoked', sessionIds: ['s1'], createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-03T00:00:00.000Z' },
  })
  const fReplace = await it.next()
  ac.abort()
  await flush()
  const fDone = await it.next()
  emit(cid, 2, 'access_filter_and_revoke_replace', {
    replaceType: fReplace.done ? '' : fReplace.value.type,
    replaceIds: fReplace.done ? [] : (fReplace.value as { value: { items: Array<{ workspaceId: string }> } }).value.items.map(x => x.workspaceId),
    doneAfterAbort: fDone.done === true,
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
