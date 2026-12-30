import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  applyLiteralEdit,
  expandHomePrefix,
  listDirectory,
  localDisplayPath,
  normalizeLineEndings,
  probe,
  probeNoFollow,
  readByteWindow,
  readForEdit,
  readTextForDiff,
  readWholeBytes,
  readWholeText,
  removeFile,
  resolveLocalTarget,
  restoreLineEndings,
  streamWholeText,
  writeFileAtomic,
} from './rc/packages/fs/fs-local/src/fsio.ts'
import { copyFileDaclWin32, readFileDaclWin32, replaceFileWin32 } from './rc/packages/fs/fs-local/src/win32.ts'

function emitTrace(caseId: string, step: number, fields: Record<string, unknown>): void {
  process.stdout.write(`TRACE|${JSON.stringify({ case: caseId, op: caseId, step, ...fields })}\n`)
}

function syncErrCode(fn: () => unknown): string {
  try {
    fn()
    return 'NO_ERROR'
  } catch (err) {
    const e = err as { code?: unknown }
    return typeof e?.code === 'string' ? e.code : 'UNKNOWN'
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

async function case1Win32AndPathResolution(): Promise<void> {
  const cid = 'case_1_win32_and_path_resolution'
  const origWin32Code = async () => {
    try {
      await readFileDaclWin32('C:\\missing\\a.txt')
      return 'NO_ERROR'
    } catch {
      return 'THREW'
    }
  }
  const _unused = origWin32Code

  const root = mkdtempSync(join(tmpdir(), 'dsh-fsio-c1-'))
  try {
    const existing = join(root, 'hello.txt')
    writeFileSync(existing, 'hi', 'utf8')
    const resExisting = await resolveLocalTarget(root, 'hello.txt')
    const resMissing = await resolveLocalTarget(root, 'sub/new.txt')
    const emptyCode = await asyncErrCode(() => resolveLocalTarget(root, '   '))
    const fileAsDirCode = await asyncErrCode(() => resolveLocalTarget(root, 'hello.txt/child.txt'))
    const pInfo = await probe(resExisting.targetKey)
    const pMissing = await probe(resMissing.targetKey)
    const lInfo = await probeNoFollow(resExisting.targetKey)
    const homeLiteral = expandHomePrefix('~user/docs')

    emitTrace(cid, 1, {
      win32Exported: typeof readFileDaclWin32 === 'function' && typeof copyFileDaclWin32 === 'function' && typeof replaceFileWin32 === 'function',
      homeLiteral,
      homeExpandedDiffers: expandHomePrefix('~/a') !== '~/a',
      displayAbsEquals: localDisplayPath(root, existing) === existing,
      existingStartsWithRoot: resExisting.displayPath === existing,
      missingSuffixEndsOk: resMissing.targetKey.endsWith(join('sub', 'new.txt')),
      emptyCode,
      fileAsDirCode,
      probeType: pInfo?.type ?? null,
      probeSize: pInfo?.size ?? -1,
      probeMissingNull: pMissing === null,
      lstatType: lInfo?.type ?? null,
    })

    emitTrace(cid, 2, {
      normCrlf: normalizeLineEndings('a\r\nb\r\nc'),
      normLoneCr: normalizeLineEndings('a\rb\r\nc'),
      restoreLf: restoreLineEndings('a\nb', 'LF'),
      restoreCrlf: restoreLineEndings('a\r\nb\nc', 'CRLF'),
    })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
  process.stdout.write(`CASE_PASS|${cid}\n`)
}

async function case2ReadStreamAndList(): Promise<void> {
  const cid = 'case_2_read_stream_and_list'
  const root = mkdtempSync(join(tmpdir(), 'dsh-fsio-c2-'))
  try {
    mkdirSync(join(root, 'dir'))
    writeFileSync(join(root, 'dir', 'b.txt'), 'bb', 'utf8')
    writeFileSync(join(root, 'dir', 'a.txt'), 'hello 世界', 'utf8')
    writeFileSync(join(root, 'dir', 'bin.dat'), Buffer.from([0x41, 0x00, 0x42]))
    writeFileSync(join(root, 'dir', 'bad.txt'), Buffer.from([0xFF, 0xFE]))
    const dirTarget = await resolveLocalTarget(root, 'dir')
    const listed = await listDirectory(dirTarget)
    const ac = new AbortController()
    ac.abort()
    const listAbortCode = await asyncErrCode(() => listDirectory(dirTarget, ac.signal))
    const listFileCode = await asyncErrCode(async () => listDirectory(await resolveLocalTarget(root, 'dir/a.txt')))

    emitTrace(cid, 1, {
      listedNames: listed.map(e => e.name),
      listedTypes: listed.map(e => e.type),
      listAbortCode,
      listFileCode,
    })

    const aTarget = await resolveLocalTarget(root, 'dir/a.txt')
    const binTarget = await resolveLocalTarget(root, 'dir/bin.dat')
    const badTarget = await resolveLocalTarget(root, 'dir/bad.txt')
    const wholeText = await readWholeText(aTarget)
    const binTextCode = await asyncErrCode(() => readWholeText(binTarget))
    const badUtf8Code = await asyncErrCode(() => readWholeText(badTarget))
    const rawBytes = await readWholeBytes(aTarget, undefined, 32)
    const tooLargeCode = await asyncErrCode(() => readWholeBytes(aTarget, undefined, 4))
    const winBytes = await readByteWindow(aTarget, { offset: 0, length: 5 })
    const emptyWin = await readByteWindow(aTarget, { offset: 0, length: 0 })
    let streamed = ''
    for await (const chunk of streamWholeText(aTarget)) streamed += chunk
    const diffOk = await readTextForDiff(aTarget.targetKey, 64)
    const diffBig = await readTextForDiff(aTarget.targetKey, 4)
    const diffBin = await readTextForDiff(binTarget.targetKey, 64)

    emitTrace(cid, 2, {
      wholeText,
      binTextCode,
      badUtf8Code,
      rawByteLen: rawBytes.length,
      tooLargeCode,
      winBytes: Array.from(winBytes),
      emptyWinLen: emptyWin.length,
      streamed,
      diffOk,
      diffBigIsNull: diffBig === null,
      diffBinIsNull: diffBin === null,
    })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
  process.stdout.write(`CASE_PASS|${cid}\n`)
}

async function case3AtomicWriteEditAndRemove(): Promise<void> {
  const cid = 'case_3_atomic_write_edit_and_remove'
  const root = mkdtempSync(join(tmpdir(), 'dsh-fsio-c3-'))
  try {
    const f = join(root, 'sub', 'note.txt')
    await writeFileAtomic(f, 'alpha\r\nbeta\r\nalpha', undefined, undefined, {}, { displayPath: f })
    const ciaCode = await asyncErrCode(() =>
      writeFileAtomic(f, 'overwrite', undefined, undefined, {}, { displayPath: f, createIfAbsent: true }),
    )
    const forEdit = await readForEdit(f, f)
    const edited = applyLiteralEdit(forEdit.content, 'alpha', 'ALPHA', true, f)
    const editMissingCode = syncErrCode(() => applyLiteralEdit('abc', 'zzz', 'x', false, f))
    const editEmptyCode = syncErrCode(() => applyLiteralEdit('abc', '', 'x', false, f))
    const editAmbigCode = syncErrCode(() => applyLiteralEdit('a a', 'a', 'b', false, f))

    emitTrace(cid, 1, {
      ciaCode,
      detectedEndings: forEdit.lineEndings,
      normalizedContent: forEdit.content,
      editedContent: edited.content,
      editedCount: edited.replacements,
      editMissingCode,
      editEmptyCode,
      editAmbigCode,
    })

    const fTarget = await resolveLocalTarget(root, 'sub/note.txt')
    const writtenBack = restoreLineEndings(edited.content, forEdit.lineEndings)
    await writeFileAtomic(f, writtenBack, undefined, undefined, {}, { displayPath: f })
    const roundTripped = await readWholeText(fTarget)
    await removeFile(f, f)
    const afterRemove = await probe(f)
    const rmMissingCode = await asyncErrCode(() => removeFile(f, f))

    emitTrace(cid, 2, {
      roundTripped,
      afterRemoveNull: afterRemove === null,
      rmMissingCode,
    })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
  process.stdout.write(`CASE_PASS|${cid}\n`)
}

async function main(): Promise<void> {
  await case1Win32AndPathResolution()
  await case2ReadStreamAndList()
  await case3AtomicWriteEditAndRemove()
  process.stdout.write('ALL_SPEC_PASS|3\n')
}

main().catch((err) => {
  process.stderr.write(`${err instanceof Error ? err.stack ?? err.message : String(err)}\n`)
  process.exit(1)
})
