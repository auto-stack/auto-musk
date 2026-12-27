import { Context } from '@deepseek-ai/cordis'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import LocalSpillStore, {
  DEFAULT_ROOT_PREFIX,
  discoverDefaultRoots,
  encodeSegment,
  isErrno,
  saveTextFile,
  sessionDir,
  sweepSpillRoots,
} from '@deepseek-ai/dsh-spill-local'
import { gatherSweepRoots } from './rc/packages/spill/spill-local/src/cleanup.ts'

const DAY_MS = 24 * 60 * 60 * 1000

function emitTrace(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ case: caseId, step, op, ...fields }))
}

function makeTempDir(prefix: string): string {
  return mkdtempSync(join(tmpdir(), prefix))
}

function writeAgedAt(p: string, content: string, mtimeMs: number): void {
  writeFileSync(p, content)
  const sec = mtimeMs / 1000
  utimesSync(p, sec, sec)
}

async function case1EncodeSegmentAndSessionDir() {
  const c = 'case_1_encode_segment_and_session_dir'
  emitTrace(c, 1, 'encode_segments', {
    prefix: DEFAULT_ROOT_PREFIX,
    plain: encodeSegment('web_fetch.txt'),
    safe: encodeSegment('a-B_9.z'),
    traversal: encodeSegment('../etc/passwd'),
    slash: encodeSegment('a/b'),
    tilde: encodeSegment('~'),
    dot: encodeSegment('.'),
    dotdot: encodeSegment('..'),
    empty: encodeSegment(''),
  })

  const d1 = sessionDir('/spill', 'sess-1')
  const d1b = sessionDir('/spill', 'sess-1')
  const d2 = sessionDir('/spill', 'sess-2')
  const base1 = basename(d1)
  emitTrace(c, 2, 'session_dirs', {
    stable: d1 === d1b,
    distinct: d1 !== d2,
    matchesShape: /^session-[0-9a-f]{12}$/.test(base1),
    base1,
    base2: basename(d2),
  })
  console.log(`CASE_PASS|${c}`)
}

async function case2SaveTextAndIsErrno() {
  const c = 'case_2_save_text_and_is_errno'
  const errOk = Object.assign(new Error('nope'), { code: 'ENOENT' })
  const errDiff = Object.assign(new Error('nope'), { code: 'EEXIST' })
  emitTrace(c, 1, 'is_errno', {
    match: isErrno(errOk, 'ENOENT'),
    mismatch: isErrno(errDiff, 'ENOENT'),
    nonError: isErrno({ code: 'ENOENT' }, 'ENOENT'),
  })

  const root = makeTempDir('dsh147-c2-')
  try {
    const saved = await saveTextFile({ root, sessionId: 'sess-1', suggestedName: 'r.txt', content: 'héllo' })
    const savedTrav = await saveTextFile({ root, sessionId: 'sess-1', suggestedName: '../../evil', content: 'x' })
    const expectedDir = sessionDir(root, 'sess-1')
    emitTrace(c, 2, 'save_text', {
      content: readFileSync(saved.path, 'utf8'),
      bytes: saved.bytes,
      sameDir: dirname(saved.path) === expectedDir,
      leafShapeOk: /^[0-9a-f]{12}-r\.txt$/.test(basename(saved.path)),
      travSameDir: dirname(savedTrav.path) === expectedDir,
      travNoSlashDotDot: !savedTrav.path.replaceAll('\\', '/').includes('/..'),
      travSuffix: basename(savedTrav.path).slice(13),
    })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${c}`)
}

async function case3SweepExpirationAndBoundaries() {
  const c = 'case_3_sweep_expiration_and_boundaries'
  const root = makeTempDir('dsh147-c3-')
  try {
    const now = Date.now()
    const cutoff = now - 30 * DAY_MS
    const sDir = sessionDir(root, 'alpha')
    const emptyDir = sessionDir(root, 'empty-old')
    const backupDir = join(root, 'session-backup')
    mkdirSync(sDir, { recursive: true })
    mkdirSync(emptyDir, { recursive: true })
    mkdirSync(backupDir, { recursive: true })

    const oldFile = join(sDir, 'old.txt')
    const boundaryFile = join(sDir, 'boundary.txt')
    const freshFile = join(sDir, 'fresh.txt')
    const emptyOldFile = join(emptyDir, 'gone.txt')
    const backupFile = join(backupDir, 'keep.txt')

    writeAgedAt(oldFile, 'old', now - 40 * DAY_MS)
    writeAgedAt(boundaryFile, 'boundary', cutoff)
    writeAgedAt(freshFile, 'fresh', now - DAY_MS)
    writeAgedAt(emptyOldFile, 'gone', now - 40 * DAY_MS)
    writeAgedAt(backupFile, 'keep', now - 40 * DAY_MS)

    const warns: string[] = []
    await sweepSpillRoots({
      roots: [{ path: root, pruneWhenEmpty: true }],
      cutoffMs: cutoff,
      warn: (m) => warns.push(m),
    })

    emitTrace(c, 1, 'sweep_files', {
      oldExists: existsSync(oldFile),
      boundaryExists: existsSync(boundaryFile),
      freshExists: existsSync(freshFile),
      emptyOldFileExists: existsSync(emptyOldFile),
      backupFileExists: existsSync(backupFile),
      warnCount: warns.length,
    })
    emitTrace(c, 2, 'sweep_dirs', {
      sDirExists: existsSync(sDir),
      emptyDirExists: existsSync(emptyDir),
      backupDirExists: existsSync(backupDir),
      rootExists: existsSync(root),
    })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${c}`)
}

async function case4DiscoverAndPruneEmptyRoots() {
  const c = 'case_4_discover_and_prune_empty_roots'
  const base = makeTempDir('dsh147-c4-')
  try {
    const now = Date.now()
    const valid = join(base, 'dsh-spill-abc123')
    const badShape = join(base, 'dsh-spill-test-extra')
    const badChar = join(base, 'dsh-spill-ab_123')
    const sym = join(base, 'dsh-spill-sym123')
    mkdirSync(valid, { recursive: true })
    mkdirSync(badShape, { recursive: true })
    mkdirSync(badChar, { recursive: true })
    symlinkSync(valid, sym, process.platform === 'win32' ? 'junction' : 'dir')

    const sDir = sessionDir(valid, 'stale')
    mkdirSync(sDir, { recursive: true })
    writeAgedAt(join(sDir, 'old.txt'), 'old', now - 40 * DAY_MS)

    const warns: string[] = []
    const found = await discoverDefaultRoots((m) => warns.push(m), base)
    const gathered = await gatherSweepRoots(valid, (m) => warns.push(m), base)
    emitTrace(c, 1, 'discover_and_gather', {
      foundCount: found.length,
      foundNames: found.map((p) => basename(p)),
      gatheredCount: gathered.length,
      activeOverridesPrune: gathered[0]?.pruneWhenEmpty === false,
    })

    await sweepSpillRoots({
      roots: found.map((p) => ({ path: p, pruneWhenEmpty: true })),
      cutoffMs: now - 30 * DAY_MS,
      warn: (m) => warns.push(m),
    })
    emitTrace(c, 2, 'pruned_prior_default', {
      validExists: existsSync(valid),
      badShapeExists: existsSync(badShape),
      badCharExists: existsSync(badChar),
      warnCount: warns.length,
    })
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${c}`)
}

async function case5LocalSpillStoreLifecycle() {
  const c = 'case_5_local_spill_store_lifecycle'
  const root = makeTempDir('dsh147-c5-')
  const base = makeTempDir('dsh147-c5b-')
  try {
    const now = Date.now()
    const oldDir = sessionDir(root, 'old-s')
    const freshDir = sessionDir(root, 'fresh-s')
    mkdirSync(oldDir, { recursive: true })
    mkdirSync(freshDir, { recursive: true })
    const oldF = join(oldDir, 'old.txt')
    const freshF = join(freshDir, 'fresh.txt')
    writeAgedAt(oldF, 'old', now - 40 * DAY_MS)
    writeAgedAt(freshF, 'fresh', now - DAY_MS)

    class TestStore extends LocalSpillStore {
      protected override defaultRootsBase(): string {
        return base
      }
    }

    const ctx = new Context()
    let store!: LocalSpillStore
    const fiber = ctx.plugin(TestStore, { root, cleanupPeriodDays: 30 })
    await new Promise((r) => setTimeout(r, 0))
    store = ctx.spillStore as LocalSpillStore

    const ref = await store.saveText({
      owner: { sessionId: 'sess-live' as any },
      source: { kind: 'tool', toolName: 'grep', callId: 'c1' as any, label: 'result' },
      suggestedName: 'grep.txt',
      content: 'hello world',
    })
    emitTrace(c, 1, 'store_save', {
      bytes: ref.bytes,
      retrievalHint: ref.retrievalHint,
      locatorExists: existsSync(ref.locator),
      locatorContent: readFileSync(ref.locator, 'utf8'),
      configDays: store.config.cleanupPeriodDays,
    })

    await fiber.dispose()
    emitTrace(c, 2, 'store_dispose_cleanup', {
      oldExists: existsSync(oldF),
      oldDirExists: existsSync(oldDir),
      freshExists: existsSync(freshF),
      rootExists: existsSync(root),
    })
  } finally {
    rmSync(root, { recursive: true, force: true })
    rmSync(base, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${c}`)
}

async function main() {
  await case1EncodeSegmentAndSessionDir()
  await case2SaveTextAndIsErrno()
  await case3SweepExpirationAndBoundaries()
  await case4DiscoverAndPruneEmptyRoots()
  await case5LocalSpillStoreLifecycle()
  console.log('ALL_SPEC_PASS|5')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
