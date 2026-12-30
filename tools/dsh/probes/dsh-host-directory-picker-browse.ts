import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { DirectoryPicker, DirectoryPickerError } from '@deepseek-ai/dsh-host-directory-picker'
import BrowseDirectoryPicker, {
  boundedInsert,
  fullyQualified,
  raceAbort,
} from '@deepseek-ai/dsh-host-directory-picker-browse'
import type { ListingCandidate } from '@deepseek-ai/dsh-host-directory-picker-browse'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ ...fields, case: caseId, step, op }))
}

async function capErr(fn: () => Promise<unknown>): Promise<Record<string, unknown>> {
  try {
    await fn()
    return { ok: true }
  } catch (err: unknown) {
    const e = err as { name?: string; code?: string; message?: string }
    return {
      ok: false,
      ...(e?.name !== undefined ? { name: e.name } : {}),
      ...(e?.code !== undefined ? { code: e.code } : {}),
      ...(e?.message !== undefined ? { message: e.message } : {}),
    }
  }
}

async function main() {
  // Case 1: pure helpers (fullyQualified, boundedInsert, raceAbort)
  const c1 = 'case_1_pure_helpers'
  const fq = {
    linuxAbs: fullyQualified('/home/x', 'linux'),
    darwinRel: fullyQualified('x/y', 'darwin'),
    winDriveBack: fullyQualified('C:\\projects', 'win32'),
    winDriveFwd: fullyQualified('C:/projects', 'win32'),
    winUncBack: fullyQualified('\\\\server\\share', 'win32'),
    winUncFwd: fullyQualified('//server/share/deep', 'win32'),
    winDrivelessBack: fullyQualified('\\foo', 'win32'),
    winDrivelessFwd: fullyQualified('/foo', 'win32'),
    winDriveRel: fullyQualified('C:relative', 'win32'),
    winUncEmpty: fullyQualified('\\\\', 'win32'),
    winUncSrvOnly: fullyQualified('\\\\server', 'win32'),
    winUncNoShare: fullyQualified('\\\\server\\', 'win32'),
  }
  const cand = (name: string): ListingCandidate => ({ name, isDirectory: true, isSymbolicLink: false })
  const win: ListingCandidate[] = []
  const e1 = boundedInsert(win, cand('m'), 2)
  const e2 = boundedInsert(win, cand('z'), 2)
  const e3 = boundedInsert(win, cand('a'), 2)
  const e4 = boundedInsert(win, cand('t'), 2)
  const e5 = boundedInsert(win, cand('m'), 2)
  emit(c1, 1, 'fully_qualified_and_bounded_insert', {
    fq,
    evictions: [e1, e2, e3, e4, e5],
    names: win.map(x => x.name),
  })

  const okNoSig = await raceAbort(Promise.resolve('ok'), undefined)
  const live = new AbortController()
  const okLive = await raceAbort(Promise.resolve('live-ok'), live.signal)
  const errLive = await capErr(() => raceAbort(Promise.reject(new Error('raw failure')), live.signal))
  let rejectLate!: (reason: unknown) => void
  const pending = new Promise<never>((_res, rej) => { rejectLate = rej })
  const ctrl = new AbortController()
  const raced = raceAbort(pending, ctrl.signal)
  ctrl.abort('caller left')
  const errLate = await capErr(() => raced)
  rejectLate(new Error('late ignored'))
  emit(c1, 2, 'race_abort', {
    okNoSig,
    okLive,
    errLiveMsg: errLive.message,
    errLateMsg: errLate.message,
  })
  console.log('CASE_PASS|' + c1)

  // Case 2: list, hidden, symlink, broken link, truncation, crumbs, relative rejection
  const c2 = 'case_2_list_and_truncation'
  const root = await mkdtemp(join(tmpdir(), 'dsh-browse-probe-'))
  try {
    await mkdir(join(root, 'projects'))
    await mkdir(join(root, 'projects', 'harness'))
    await mkdir(join(root, '.hidden-dir'))
    await writeFile(join(root, 'notes.txt'), 'not a directory')
    await symlink(join(root, 'projects'), join(root, 'linked'), 'junction')
    await symlink(join(root, 'gone'), join(root, 'broken'), 'junction')

    const ctx = new Context()
    const svc = new BrowseDirectoryPicker(ctx, { maxEntries: 1000 })
    const cap = svc.capability()
    if (cap.kind !== 'browse') throw new Error('expected browse')
    const listing = await cap.list(root)
    const missing = await capErr(() => cap.list(join(root, 'no-such-dir')))
    const relList = await capErr(() => cap.list('projects'))
    const gone = new AbortController()
    gone.abort(new Error('caller left'))
    const abortedList = await capErr(() => cap.list(root, gone.signal))
    emit(c2, 1, 'list_basic_and_errors', {
      inheritsDirectoryPicker: svc instanceof DirectoryPicker,
      capKind: cap.kind,
      sameCapRef: svc.capability() === cap,
      entryNames: listing.entries.map(e => e.name),
      entryHidden: listing.entries.map(e => e.hidden),
      truncated: listing.truncated,
      crumbTailMatchesBase: listing.crumbs.at(-1)?.name === basename(root) && listing.crumbs.at(-1)?.path === root,
      crumbRootMatchesPath: listing.crumbs[0]?.name === listing.crumbs[0]?.path,
      missingCode: missing.code,
      missingIsErr: missing.name === DirectoryPickerError.name,
      relCode: relList.code,
      abortedMsg: abortedList.message,
    })

    const svcCut = new BrowseDirectoryPicker(new Context(), { maxEntries: 1 })
    const capCut = svcCut.capability()
    if (capCut.kind !== 'browse') throw new Error('expected browse')
    const cut = await capCut.list(root)
    const exact = await capCut.list(join(root, 'projects'))
    emit(c2, 2, 'list_max_entries_cut', {
      cutNames: cut.entries.map(e => e.name),
      cutTruncated: cut.truncated,
      exactNames: exact.entries.map(e => e.name),
      exactTruncated: exact.truncated,
    })
    console.log('CASE_PASS|' + c2)

    // Case 3: createDirectory & validation
    const c3 = 'case_3_create_directory'
    const created = await cap.createDirectory(root, 'fresh')
    const afterList = await cap.list(root)
    const existsErr = await capErr(() => cap.createDirectory(root, 'projects'))
    emit(c3, 1, 'create_and_exists', {
      createdMatchesJoin: created === join(root, 'fresh'),
      containsFresh: afterList.entries.some(e => e.name === 'fresh'),
      existsCode: existsErr.code,
    })

    const segErrors: string[] = []
    for (const bad of ['', '  ', '.', '..', 'a/b', 'a\\b']) {
      const e = await capErr(() => cap.createDirectory(root, bad))
      segErrors.push(String(e.code))
    }
    const relCreate = await capErr(() => cap.createDirectory('projects', 'child'))
    const missingParent = await capErr(() => cap.createDirectory(join(root, 'no-such-dir'), 'child'))
    emit(c3, 2, 'create_validation', {
      segErrors,
      relCreateCode: relCreate.code,
      missingParentCode: missingParent.code,
    })
    console.log('CASE_PASS|' + c3)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
  console.log('ALL_SPEC_PASS|3')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
