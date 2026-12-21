import { Context } from '@deepseek-ai/cordis'
import { HarnessError } from '@deepseek-ai/dsh-error'
import {
  FS_ERROR_CODES,
  FileSystem,
  FsError,
  FsTargetKey,
  FsVersion,
  fsErrorFromErrno,
} from '@deepseek-ai/dsh-fs'
import type {
  FsDirEntry,
  FsEditOutcome,
  FsEditRequest,
  FsInfo,
  FsPathInfo,
  FsTarget,
  FsWriteIntent,
  FsWriteOutcome,
} from '@deepseek-ai/dsh-fs'

function trace(caseName: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...fields })}`)
}

class FakeFs extends FileSystem {
  files = new Map<string, string>()

  override async resolve(path: string): Promise<FsTarget> {
    return { targetKey: FsTargetKey(path), displayPath: path }
  }
  override processPath(target: FsTarget): string { return String(target.targetKey) }
  override fileUrl(target: FsTarget): string { return `file:///${target.targetKey}` }
  override contains(parent: FsTarget, child: FsTarget): boolean {
    return child.targetKey === parent.targetKey || String(child.targetKey).startsWith(`${parent.targetKey}/`)
  }
  override async stat(target: FsTarget): Promise<FsInfo | undefined> {
    const content = this.files.get(target.targetKey)
    if (content === undefined) return undefined
    return { version: FsVersion('v1'), type: 'file', size: content.length }
  }
  override async lstat(path: string): Promise<FsPathInfo | undefined> {
    const content = this.files.get(path)
    if (content === undefined) return undefined
    return { version: FsVersion('v1'), type: 'file', size: content.length }
  }
  override async readText(target: FsTarget): Promise<string> {
    const content = this.files.get(target.targetKey)
    if (content === undefined) throw new FsError(`not found: ${target.displayPath}`, 'FS_NOT_FOUND')
    return content
  }
  override async streamText(target: FsTarget): Promise<AsyncIterable<string>> {
    const content = await this.readText(target)
    return (async function* () { yield content })()
  }
  override async readBytes(target: FsTarget, _signal: AbortSignal | undefined, maxBytes: number): Promise<Uint8Array> {
    const bytes = new TextEncoder().encode(await this.readText(target))
    if (bytes.length > maxBytes) throw new FsError(`too large: ${target.displayPath}`, 'FS_TOO_LARGE')
    return bytes
  }
  override async readByteRange(target: FsTarget, range: { offset: number; length: number }): Promise<Uint8Array> {
    return new TextEncoder().encode(await this.readText(target)).subarray(range.offset, range.offset + range.length)
  }
  override async listDir(target: FsTarget): Promise<FsDirEntry[]> {
    return [{
      name: 'a.txt',
      type: 'file',
      target: { targetKey: FsTargetKey(`${target.targetKey}/a.txt`), displayPath: `${target.displayPath}/a.txt` },
      size: 2,
      version: FsVersion('v1'),
    }]
  }
  override async writeText(target: FsTarget, content: string, _expected?: FsWriteIntent): Promise<FsWriteOutcome> {
    const before = this.files.get(target.targetKey) ?? null
    this.files.set(target.targetKey, content)
    return { operation: before !== null ? 'update' : 'create', version: FsVersion('v2'), before, after: content }
  }
  override async editText(target: FsTarget, edit: FsEditRequest): Promise<FsEditOutcome> {
    const content = this.files.get(target.targetKey) ?? ''
    const after = content.split(edit.oldString).join(edit.newString)
    this.files.set(target.targetKey, after)
    return { version: FsVersion('v3'), before: content, after }
  }
  override async patchText(): Promise<never> { throw new FsError('patch unsupported', 'FS_IO_ERROR') }
  override async deleteFile(): Promise<never> { throw new FsError('delete unsupported', 'FS_IO_ERROR') }
  override async moveFile(): Promise<never> { throw new FsError('move unsupported', 'FS_IO_ERROR') }
}

async function case1(): Promise<void> {
  const c = 'case_1_v01_branders_and_fs_error'
  trace(c, 1, 'branders_and_codes', {
    targetKey: FsTargetKey('k/a.txt'),
    version: FsVersion('v1'),
    codes: [...FS_ERROR_CODES],
  })

  const root = new Error('EACCES: denied')
  const e1 = new FsError('nope', 'FS_NOT_FOUND')
  const e2 = new FsError('cannot read', 'FS_ABORTED', { cause: root })
  trace(c, 2, 'fs_error_shape', {
    e1: { name: e1.name, code: e1.code, message: e1.message, isHarness: e1 instanceof HarnessError, hasCause: 'cause' in e1 },
    e2: { name: e2.name, code: e2.code, message: e2.message, sameCause: e2.cause === root },
  })
  console.log(`CASE_PASS|${c}`)
}

async function case2(): Promise<void> {
  const c = 'case_2_v02_errno_classification'
  const errno = (code: string): Error => Object.assign(new Error(`${code}: injected`), { code })
  const mapped = ['ENOENT', 'ENOTDIR', 'EACCES', 'EPERM', 'EISDIR', 'ELOOP'].map((code) => {
    const cause = errno(code)
    const out = fsErrorFromErrno('read', '~/a', cause) as FsError
    return {
      input: code,
      name: out.name,
      code: out.code,
      message: out.message,
      sameCause: out.cause === cause,
    }
  })
  trace(c, 1, 'errno_mapped', { mapped })

  const typed = new FsError('already typed', 'FS_TOO_LARGE')
  const plain = new Error('defect')
  const numCode = Object.assign(new Error('numeric code'), { code: 1 })
  trace(c, 2, 'errno_passthrough', {
    typedSame: fsErrorFromErrno('read', 'a', typed) === typed,
    plainSame: fsErrorFromErrno('read', 'a', plain) === plain,
    numCodeSame: fsErrorFromErrno('read', 'a', numCode) === numCode,
    strSame: fsErrorFromErrno('read', 'a', 'not an error') === 'not an error',
  })
  console.log(`CASE_PASS|${c}`)
}

async function case3(): Promise<void> {
  const c = 'case_3_v03_file_system_service_and_defaults'
  const ctx = new Context()
  const pf = ctx.plugin(FakeFs)
  await pf.await()
  const fs = ctx.fs as FakeFs
  const target = await fs.resolve('a.txt')
  const statAbsent = await fs.stat(target)
  const w1 = await fs.writeText(target, 'hi')
  const w2 = await fs.writeText(target, 'hello')
  const statPresent = await fs.stat(target)
  const e1 = await fs.editText(target, { oldString: 'ell', newString: 'er', replaceAll: false })
  trace(c, 1, 'service_and_crud', {
    hasFs: ctx.get('fs') !== undefined,
    sandboxModeUndef: fs.sandboxMode === undefined,
    hostMapUndef: fs.processPathFromHostPath('/host/file') === undefined,
    statAbsentUndef: statAbsent === undefined,
    w1,
    w2,
    statPresent,
    e1,
    readBack: await fs.readText(target),
  })

  let watchReject = { name: '', code: '', message: '' }
  try {
    await fs.watch(target, () => {}, new AbortController().signal)
  } catch (err) {
    const fe = err as FsError
    watchReject = { name: fe.name, code: fe.code, message: fe.message }
  }
  const ac = new AbortController()
  ac.abort(new Error('stopped'))
  let watchSyncThrew = false
  let watchAbortMsg = ''
  try {
    const p = fs.watch(target, () => {}, ac.signal)
    await p
  } catch (err) {
    watchSyncThrew = true
    watchAbortMsg = err instanceof Error ? err.message : String(err)
  }
  trace(c, 2, 'watch_defaults', { watchReject, watchSyncThrew, watchAbortMsg })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${c}`)
}

async function case4(): Promise<void> {
  const c = 'case_4_v04_events_and_lifecycle'
  const ctx = new Context()
  const pf = ctx.plugin(FakeFs)
  await pf.await()
  const obsLog: Array<{ key: string; kind: string }> = []
  ctx.on('fs/observed', (t, obs) => { obsLog.push({ key: String(t.targetKey), kind: obs.kind }) })
  ctx.on('fs/write-intent', (_t, _actor, next) => ({ kind: 'createIfAbsent' }) as const || next())
  const t = await ctx.fs.resolve('doc.md')
  ctx.emit('fs/observed', t, { kind: 'present', version: FsVersion('v9') }, undefined)
  const intent = await ctx.waterfall('fs/write-intent', t, undefined, () => undefined)
  trace(c, 1, 'events', { obsLog, intent })

  let dupRejected = false
  try {
    const f2 = ctx.plugin(FakeFs)
    await f2.await()
  } catch {
    dupRejected = true
  }
  const presentBefore = ctx.get('fs') !== undefined
  await pf.dispose()
  const presentAfter = ctx.get('fs') !== undefined
  trace(c, 2, 'lifecycle', { dupRejected, presentBefore, presentAfter })
  await ctx.fiber.dispose()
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
