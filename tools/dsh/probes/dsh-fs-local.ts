import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { FileSystem } from '@deepseek-ai/dsh-fs'
import { parsePatch } from '@deepseek-ai/dsh-fs-patch'
import LocalFileSystem from '@deepseek-ai/dsh-fs-local'

function emitTrace(caseId: string, step: number, fields: Record<string, unknown>): void {
  process.stdout.write(`TRACE|${JSON.stringify({ case: caseId, op: caseId, step, ...fields })}\n`)
}

function syncErrCode(fn: () => unknown): string {
  try {
    fn()
    return 'NO_ERROR'
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

async function asyncErrCode(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn()
    return 'NO_ERROR'
  } catch (err) {
    const e = err as { code?: unknown }
    return typeof e?.code === 'string' ? e.code : 'UNKNOWN'
  }
}

async function case1ServiceConfigAndPaths(): Promise<void> {
  const cid = 'case_1_service_config_and_paths'
  const root = mkdtempSync(join(tmpdir(), 'dsh-lfs-c1-'))
  try {
    const defaults = LocalFileSystem.Config({})
    const badZero = syncErrCode(() => new LocalFileSystem(new Context(), { cwd: root, diffBasisMaxBytes: 0 }))
    const badFrac = syncErrCode(() => new LocalFileSystem(new Context(), { cwd: root, diffBasisMaxBytes: 1.5 }))
    const badBig = syncErrCode(() => new LocalFileSystem(new Context(), { cwd: root, diffBasisMaxBytes: 900_000_000 }))
    const fs = new LocalFileSystem(new Context(), { cwd: root, diffBasisMaxBytes: 1024 })
    const tA = await fs.resolve('a.txt')
    const tDir = await fs.resolve('sub')
    const tChild = await fs.resolve('sub/b.txt')
    const tSibling = await fs.resolve('sub-other/b.txt')

    emitTrace(cid, 1, {
      inheritsFileSystem: fs instanceof FileSystem,
      defaultDiffMax: defaults.diffBasisMaxBytes,
      badZeroHasMsg: badZero.includes('positive safe integer'),
      badFracHasMsg: badFrac.includes('positive safe integer'),
      badBigHasLimit: badBig.includes('536870888'),
      processPathMatchesKey: fs.processPath(tA) === tA.targetKey,
      relHostPathUndef: fs.processPathFromHostPath('rel/a.txt') === undefined,
      fileUrlStartsWithFile: fs.fileUrl(tA).startsWith('file://'),
    })

    const missingStat = await fs.stat(tA)
    const emptyLstatCode = await asyncErrCode(() => fs.lstat(''))
    const wsLstatCode = await asyncErrCode(() => fs.lstat('   '))
    emitTrace(cid, 2, {
      containsSelf: fs.contains(tDir, tDir),
      containsChild: fs.contains(tDir, tChild),
      containsSibling: fs.contains(tDir, tSibling),
      missingStatUndef: missingStat === undefined,
      emptyLstatCode,
      wsLstatCode,
    })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
  process.stdout.write(`CASE_PASS|${cid}\n`)
}

async function case2WriteEditPatchAndLocks(): Promise<void> {
  const cid = 'case_2_write_edit_patch_and_locks'
  const root = mkdtempSync(join(tmpdir(), 'dsh-lfs-c2-'))
  try {
    const ctx = new Context()
    const fs = new LocalFileSystem(ctx, { cwd: root, diffBasisMaxBytes: 1024 })
    const t = await fs.resolve('doc.txt')
    const w1 = await fs.writeText(t, 'one\r\ntwo\r\nthree', { kind: 'createIfAbsent' })
    const ciaCode = await asyncErrCode(() => fs.writeText(t, 'x', { kind: 'createIfAbsent' }))
    const staleCode = await asyncErrCode(() => fs.writeText(t, 'x', { kind: 'replaceIfVersion', version: 'wrong' as never }))
    const w2 = await fs.writeText(t, 'one\r\nTWO\r\nthree', { kind: 'replaceIfVersion', version: w1.version })

    emitTrace(cid, 1, {
      w1Op: w1.operation,
      w1BeforeNull: w1.before === null,
      w1After: w1.after,
      ciaCode,
      staleCode,
      w2Op: w2.operation,
      w2Before: w2.before,
      w2After: w2.after,
    })

    const e1 = await fs.editText(t, { oldString: 'TWO', newString: '2', replaceAll: false }, { version: w2.version })
    const editStale = await asyncErrCode(() => fs.editText(t, { oldString: '2', newString: '3', replaceAll: false }, { version: w2.version }))
    const ops = parsePatch('*** Begin Patch\n*** Update File: doc.txt\n@@\n one\n-2\n+TWO_PATCHED\n three\n*** End Patch')
    const updateOp = ops[0]
    if (updateOp?.kind !== 'update') throw new Error('expected update op')
    const p1 = await fs.patchText(t, updateOp.hunks, { version: e1.version })
    const badOps = parsePatch('*** Begin Patch\n*** Update File: doc.txt\n@@\n-MISSING\n+X\n*** End Patch')
    const badOp = badOps[0]
    if (badOp?.kind !== 'update') throw new Error('expected update op')
    const patchBadCode = await asyncErrCode(() => fs.patchText(t, badOp.hunks, { version: p1.version }))

    emitTrace(cid, 2, {
      e1Before: e1.before,
      e1After: e1.after,
      editStale,
      p1After: p1.after,
      patchBadCode,
    })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
  process.stdout.write(`CASE_PASS|${cid}\n`)
}

async function case3DeleteMoveAndWatch(): Promise<void> {
  const cid = 'case_3_delete_move_and_watch'
  const root = mkdtempSync(join(tmpdir(), 'dsh-lfs-c3-'))
  try {
    const ctx = new Context()
    const fs = new LocalFileSystem(ctx, { cwd: root, diffBasisMaxBytes: 1024 })
    const src = await fs.resolve('src.txt')
    const dst = await fs.resolve('dst.txt')
    const wSrc = await fs.writeText(src, 'alpha\nbeta')
    const sameCode = await asyncErrCode(() => fs.moveFile(src, src, {}))
    const mv = await fs.moveFile(src, dst, { expectedSource: { version: wSrc.version } })
    const srcAfterMv = await fs.stat(src)
    const dstText = await fs.readText(dst)

    emitTrace(cid, 1, {
      sameCode,
      mvSrcBefore: mv.sourceBefore,
      mvDstOp: mv.destination.operation,
      mvDstAfter: mv.destination.after,
      mvSrcDeleted: mv.sourceDeleted,
      srcGone: srcAfterMv === undefined,
      dstText,
    })

    const del = await fs.deleteFile(dst, { version: mv.destination.version })
    const delStale = await asyncErrCode(() => fs.deleteFile(dst, { version: mv.destination.version }))
    const ac = new AbortController()
    ac.abort()
    const watchAbort = await asyncErrCode(() => fs.watch(dst, () => {}, ac.signal))
    emitTrace(cid, 2, {
      delBefore: del.before,
      delStale,
      watchAbortThrown: watchAbort !== 'NO_ERROR',
    })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
  process.stdout.write(`CASE_PASS|${cid}\n`)
}

async function main(): Promise<void> {
  await case1ServiceConfigAndPaths()
  await case2WriteEditPatchAndLocks()
  await case3DeleteMoveAndWatch()
  process.stdout.write('ALL_SPEC_PASS|3\n')
}

main().catch((err) => {
  process.stderr.write(`${err instanceof Error ? err.stack ?? err.message : String(err)}\n`)
  process.exit(1)
})
