// Behavioral trace probe for PLAN-184 (`@deepseek-ai/dsh-workspace-changes` Slice 1/2).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { parseNumstat } from './rc/packages/deliverables/workspace-changes/src/numstat.ts'
import { compareDisplay, displayPathOf, durablePathOf, isInside, isTemporaryPath } from './rc/packages/deliverables/workspace-changes/src/paths.ts'
import { compareText } from './rc/packages/deliverables/workspace-changes/src/compare.ts'
import { captureFile, sameCapture } from './rc/packages/deliverables/workspace-changes/src/capture.ts'
import { GitRunner, blobText, diffTrees, gitlinkPaths, ignoredPaths, treeBlob } from './rc/packages/deliverables/workspace-changes/src/git.ts'

function emit(caseId: string, step: number, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, op: caseId, step, ...fields })}`)
}

function captureErr(fn: () => unknown): string {
  try {
    fn()
    return 'NO_ERROR'
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

function case1PathsAndNumstat(): void {
  const cid = 'case_1_paths_and_numstat'
  const cwd = '/home/u/proj/pkg'
  const root = '/home/u/proj'
  const home = '/home/u'
  const sorted = [{ display: 'src/b' }, { display: '~/x' }, { display: '../a' }, { display: '/etc/h' }, { display: 'src/a' }]
    .sort(compareDisplay)
    .map(f => f.display)
  emit(cid, 1, {
    dCwd: displayPathOf('/home/u/proj/pkg/src/a.ts', cwd, root, home),
    dRepo: displayPathOf('/home/u/proj/other/b.ts', cwd, root, home),
    dHome: displayPathOf('/home/u/.zshrc', cwd, root, home),
    dAbs: displayPathOf('/etc/hosts', cwd, root, home),
    dNoHome: displayPathOf('/home/u/.zshrc', cwd, root, ''),
    durIn: durablePathOf('/home/u/proj/pkg/a.ts', cwd),
    durOut: durablePathOf('/home/u/proj/b.ts', cwd),
    tmpHit: isTemporaryPath('/tmp/x', ['/tmp']),
    tmpMiss: isTemporaryPath('/tmpfoo/x', ['/tmp']),
    insideRoot: isInside('/home/u/proj', '/home/u/proj'),
    sorted,
  })

  const parsed = parseNumstat(['3\t1\tsrc/a.ts', '-\t-\timg.png', '2\t0\t', 'old.txt', 'new.txt', '1\t0\ta\tb.txt', ''].join('\0'))
  const empty = parseNumstat('')
  emit(cid, 2, {
    parsed,
    emptyLen: empty.length,
    errNoNul: captureErr(() => parseNumstat('1\t1\ta.txt')),
    errMalformed: captureErr(() => parseNumstat('garbage\0')),
    errRename: captureErr(() => parseNumstat('1\t0\t\0old.txt\0')),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2CompareAndCapture(): Promise<void> {
  const cid = 'case_2_compare_and_capture'
  const before = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].join('\n')
  const after = ['a', 'b', 'c', 'D', 'e', 'f', 'g', 'h', 'i', 'j', 'k'].join('\n')
  const merged = compareText(before, after, 100)
  const far = compareText(`${before}\n${'z\n'.repeat(10)}end`, `${after}\n${'z\n'.repeat(10)}END`, 100)
  const added = compareText(null, 'x\ny\n', 100)
  const deleted = compareText('x\n', null, 100)
  const same = compareText('same\n', 'same\n', 100)
  const emptyPair = compareText(null, null, 100)
  const coarseBefore = Array.from({ length: 4000 }, (_, i) => `old ${i}`).join('\n')
  const coarseAfter = Array.from({ length: 4000 }, (_, i) => `new ${i}`).join('\n')
  const coarse = compareText(coarseBefore, coarseAfter, 1)
  emit(cid, 1, {
    mergedAdded: merged.added,
    mergedDeleted: merged.deleted,
    mergedCoarse: merged.coarse,
    mergedHunks: merged.hunks,
    farRanges: far.hunks.map(h => [h.oldStart, h.oldLines, h.newStart, h.newLines]),
    addedMeta: [added.added, added.deleted, added.hunks[0]?.oldStart, added.hunks[0]?.oldLines, added.hunks[0]?.newStart, added.hunks[0]?.newLines],
    deletedMeta: [deleted.added, deleted.deleted],
    sameHunks: same.hunks.length,
    emptyHunks: emptyPair.hunks.length,
    coarseFlag: coarse.coarse,
    coarseAdded: coarse.added,
    coarseDeleted: coarse.deleted,
    coarseHunkCount: coarse.hunks.length,
  })

  const root = mkdtempSync(join(tmpdir(), 'dsh-wc-cap-'))
  try {
    const store = join(root, 'captures')
    writeFileSync(join(root, 'a.txt'), 'one\ntwo\n')
    writeFileSync(join(root, 'same.txt'), 'one\ntwo\n')
    writeFileSync(join(root, 'big.txt'), 'x'.repeat(17))
    writeFileSync(join(root, 'bin.dat'), Uint8Array.of(65, 0, 66))
    mkdirSync(join(root, 'dir'))
    const a = await captureFile(join(root, 'a.txt'), store, 16)
    const s = await captureFile(join(root, 'same.txt'), store, 16)
    const big = await captureFile(join(root, 'big.txt'), store, 16)
    const miss = await captureFile(join(root, 'missing.txt'), store, 16)
    const bin = await captureFile(join(root, 'bin.dat'), store, 16)
    const dir = await captureFile(join(root, 'dir'), store, 16)
    emit(cid, 2, {
      aKind: a?.kind,
      aBinary: a?.kind === 'file' ? a.binary : null,
      aDigest: a?.kind === 'file' ? basename(a.file) : null,
      sameDigestEq: a?.kind === 'file' && s?.kind === 'file' ? basename(a.file) === basename(s.file) : false,
      bigKind: big?.kind,
      missKind: miss?.kind,
      binBinary: bin?.kind === 'file' ? bin.binary : null,
      dirUndef: dir === undefined,
      sameAbsent: sameCapture({ kind: 'absent' }, { kind: 'absent' }),
      sameOversized: sameCapture({ kind: 'oversized' }, { kind: 'oversized' }),
      sameFiles: a && s ? sameCapture(a, s) : false,
    })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
  console.log(`CASE_PASS|${cid}`)
}

async function case3GitHelpers(): Promise<void> {
  const cid = 'case_3_git_helpers'
  const lastEnvs: Array<Record<string, string> | undefined> = []
  const lastArgvs: Array<readonly string[]> = []
  const makeFakeSub = (responses: Array<{ exitCode: number; stdout: string; stderr?: string; lossy?: boolean }>) => {
    let idx = 0
    return {
      spawn(sp: { argv: readonly string[]; env?: Record<string, string> }) {
        lastArgvs.push(sp.argv)
        lastEnvs.push(sp.env)
        const r = responses[idx++] ?? { exitCode: 0, stdout: '' }
        const makeReader = (text: string, lossy: boolean) => ({ readFrom: () => ({ text, lossy, nextOffset: text.length }) })
        return {
          collected: {
            stdout: makeReader(r.stdout, r.lossy ?? false),
            stderr: makeReader(r.stderr ?? '', false),
          },
          done: Promise.resolve({ exitCode: r.exitCode, signal: null }),
          terminate() {},
        }
      },
    }
  }
  const signal = new AbortController().signal
  const ws = { root: '/repo', gitDir: '/repo/.git', scratch: '/tmp/wc', env: { GIT_OBJECT_DIRECTORY: '/tmp/wc/objects' }, excludes: [] }

  const sub1 = makeFakeSub([
    { exitCode: 0, stdout: '100644 blob abcdef0123456789 42\ta[1].txt\0' },
    { exitCode: 0, stdout: '040000 tree abcdef0123456789 -\tdir\0' },
    { exitCode: 0, stdout: 'hello\n' },
  ])
  const g1 = new GitRunner(sub1 as never, 'git', { timeoutMs: 5000, outputMaxBytes: 1024 })
  const tb = await treeBlob(g1, ws, 'HEAD', 'a[1].txt', signal)
  const tbTree = await treeBlob(g1, ws, 'HEAD', 'dir', signal)
  const bt = await blobText(g1, ws, 'abcdef0123456789', 64, signal)
  emit(cid, 1, {
    blob: tb,
    treeNull: tbTree === null,
    literalEnv: lastEnvs[0]?.GIT_LITERAL_PATHSPECS,
    configCount: lastEnvs[0]?.GIT_CONFIG_COUNT,
    promptEnv: lastEnvs[0]?.GIT_TERMINAL_PROMPT,
    lcAll: lastEnvs[0]?.LC_ALL,
    blobText: bt,
  })

  const sub2 = makeFakeSub([
    { exitCode: 0, stdout: '2\t1\tsrc/a.ts\0' },
    { exitCode: 0, stdout: '160000 abcdef 0\tsub/mod\x00100644 123456 0\tREADME.md\x00' },
    { exitCode: 1, stdout: '' },
    { exitCode: 0, stdout: 'dist/a.js\0\0' },
  ])
  const g2 = new GitRunner(sub2 as never, 'git', { timeoutMs: 5000, outputMaxBytes: 1024 })
  const sameDiff = await diffTrees(g2, ws, 't1', 't1', signal)
  const diff = await diffTrees(g2, ws, 't1', 't2', signal)
  const links = [...await gitlinkPaths(g2, ws, signal)]
  const ignNone = [...await ignoredPaths(g2, ws, ['a.ts'], signal)]
  const ignSome = [...await ignoredPaths(g2, ws, ['dist/a.js'], signal)]
  emit(cid, 2, {
    sameDiffLen: sameDiff.length,
    diff,
    links,
    ignNone,
    ignSome,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  case1PathsAndNumstat()
  await case2CompareAndCapture()
  await case3GitHelpers()
  console.log('ALL_SPEC_PASS|3')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
