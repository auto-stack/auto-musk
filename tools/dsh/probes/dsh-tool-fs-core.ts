// Behavioral trace probe for PLAN-191 (`@deepseek-ai/dsh-tool-fs` Slice 1/4: 7/21 files).
import { FsError } from '@deepseek-ai/dsh-fs'
import { remediateFsError } from './rc/packages/fs/tool-fs/src/error.ts'
import { IMAGE_INPUT_ERROR_CODES, ImageInputError } from './rc/packages/fs/tool-fs/src/image-error.ts'
import { mutationResult } from './rc/packages/fs/tool-fs/src/mutation-result.ts'
import { sessionResolveOptions } from './rc/packages/fs/tool-fs/src/session-cwd.ts'
import { resolveRegularReadTarget } from './rc/packages/fs/tool-fs/src/read-target.ts'
import { DIFF_CONTEXT, computeHunkDiffs, diffsFromMeta, pathFromMeta, stoppedFromMeta } from './rc/packages/fs/tool-fs/src/diff.ts'
import { FsSandboxController } from './rc/packages/fs/tool-fs/src/sandbox.ts'

function emit(caseId: string, step: number, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, op: caseId, step, ...fields })}`)
}

function captureErr(fn: () => unknown): { name: string; code: string; message: string } {
  try {
    fn()
    return { name: 'NONE', code: 'NONE', message: 'NO_ERROR' }
  } catch (err) {
    const e = err as { name?: string; code?: string; message?: string }
    return { name: String(e?.name ?? 'Error'), code: String(e?.code ?? ''), message: String(e?.message ?? err) }
  }
}

async function captureAsyncErr(fn: () => Promise<unknown>): Promise<{ name: string; code: string; message: string }> {
  try {
    await fn()
    return { name: 'NONE', code: 'NONE', message: 'NO_ERROR' }
  } catch (err) {
    const e = err as { name?: string; code?: string; message?: string }
    return { name: String(e?.name ?? 'Error'), code: String(e?.code ?? ''), message: String(e?.message ?? err) }
  }
}

function case1ErrorsAndImageError(): void {
  const cid = 'case_1_errors_and_image_error'
  const notObs = remediateFsError(new FsError('raw reason', 'FS_NOT_OBSERVED'), 'a/b.ts')
  const stale = remediateFsError(new FsError('changed since read', 'FS_STALE_VERSION'), 'a/b.ts')
  const other = remediateFsError(new FsError('missing', 'FS_EDIT_NOT_FOUND'), 'a/b.ts')
  const plain = remediateFsError(new Error('boom'), 'a/b.ts')
  emit(cid, 1, {
    notObsCode: notObs.code,
    notObsMsg: notObs.message,
    staleCode: stale.code,
    staleMsg: stale.message,
    otherSame: other.message === 'missing',
    plainSame: plain instanceof Error && plain.message === 'boom',
  })

  const imgErr = new ImageInputError('bad model', 'IMAGE_UNSUPPORTED_MODEL')
  emit(cid, 2, {
    codes: [...IMAGE_INPUT_ERROR_CODES],
    imgName: imgErr.name,
    imgCode: imgErr.code,
    imgMsg: imgErr.message,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2DiffAndMetaHelpers(): Promise<void> {
  const cid = 'case_2_diff_and_meta_helpers'
  const before = Array.from({ length: 8 }, (_, i) => `line${i + 1}`).join('\n') + '\n'
  const after = before.replace('line4', 'CHANGED')
  const single = computeHunkDiffs('f.txt', before, after)
  const insert = computeHunkDiffs('n.txt', '', 'a\nb\n')
  const same = computeHunkDiffs('s.txt', 'abc\n', 'abc\n')
  emit(cid, 1, {
    diffContext: DIFF_CONTEXT,
    single,
    insert,
    sameCount: same.length,
  })

  const okMeta = { diffs: single, stopped: true, path: 'f.txt' }
  const badDiffs = diffsFromMeta({ diffs: [{ path: 'f.txt', oldText: 123, newText: 'x' }] })
  emit(cid, 2, {
    diffsOkLen: diffsFromMeta(okMeta)?.length ?? -1,
    diffsBad: badDiffs === undefined ? null : badDiffs,
    stoppedTrue: stoppedFromMeta(okMeta),
    stoppedFalse: stoppedFromMeta({ stopped: 'true' }),
    pathOk: pathFromMeta(okMeta),
    pathEmpty: pathFromMeta({ path: '' }) === undefined ? null : 'SET',
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3TargetMutationAndSandbox(): Promise<void> {
  const cid = 'case_3_target_mutation_and_sandbox'
  const emitted: Array<{ event: string; kind: string }> = []
  const ctx = {
    emit: (ev: string, _t: unknown, obs: { kind: string }) => { emitted.push({ event: ev, kind: obs.kind }) },
    fs: {
      sandboxMode: undefined,
      processPath: (t: { displayPath: string }) => `/abs/${t.displayPath}`,
      resolve: async (req: string, opts: { cwd?: string }) => ({ displayPath: opts.cwd ? `${opts.cwd}/${req}` : req }),
      stat: async (t: { displayPath: string }) => (
        t.displayPath.endsWith('missing.txt')
          ? undefined
          : t.displayPath.endsWith('dir')
            ? { type: 'directory' }
            : { type: 'file', size: 10 }
      ),
    },
    workingDirectory: { ensure: async () => '/wd' },
    get: () => undefined,
  }
  const ac = new AbortController()
  const optsNoAgent = await sessionResolveOptions(ctx as never, { signal: ac.signal } as never)
  const optsAgent = await sessionResolveOptions(ctx as never, { agent: { id: 'a1' }, signal: ac.signal } as never)
  const mr = mutationResult(ctx as never, { displayPath: 'x.txt' } as never, { version: 'v1', created: true } as never, { signal: ac.signal } as never)
  const missErr = await captureAsyncErr(() => resolveRegularReadTarget(ctx as never, { signal: ac.signal } as never, 'missing.txt'))
  const dirErr = await captureAsyncErr(() => resolveRegularReadTarget(ctx as never, { signal: ac.signal } as never, 'dir'))
  emit(cid, 1, {
    optsNoAgentHasCwd: optsNoAgent.cwd !== undefined,
    optsAgentCwd: optsAgent.cwd,
    mr,
    missCode: missErr.code,
    missMsg: missErr.message,
    dirCode: dirErr.code,
    dirMsg: dirErr.message,
    emitted,
  })

  const missingPolErr = captureErr(() => new FsSandboxController({
    fs: { sandboxMode: 'workspace-write' },
    get: () => undefined,
  } as never))
  const ctrl = new FsSandboxController({
    fs: { sandboxMode: 'workspace-write' },
    get: (k: string) => (k === 'sandboxPolicy' ? { resolve: () => ({ mode: 'workspace-write', workspaceRoot: '/ws', allowNetwork: false, writableRoots: ['/ws'] }) } : undefined),
  } as never)
  const denied = ctrl.mapError(new FsError('nope', 'FS_SANDBOX_DENIED'), { mode: 'workspace-write', workspaceRoot: '/ws', allowNetwork: false, writableRoots: ['/ws'] })
  const pass = ctrl.mapError(new FsError('other', 'FS_NOT_FOUND'), undefined)
  emit(cid, 2, {
    missingPolMsg: missingPolErr.message,
    escalationModes: [...ctrl.escalationModes],
    schemaKeys: Object.keys(ctrl.schemaFields()).sort(),
    deniedCode: denied.code,
    deniedHasSandbox: denied.message.includes('[sandbox: workspace-write]'),
    passCode: pass.code,
  })
  const unsandboxed = new FsSandboxController({
    fs: { sandboxMode: undefined },
    get: () => undefined,
  } as never)
  const emptySpErr = await captureAsyncErr(() => unsandboxed.resolvePolicy('write', { sandbox_permissions: '', justification: 'need' }, { signal: ac.signal } as never))
  const unavailErr = await captureAsyncErr(() => unsandboxed.resolvePolicy('write', { sandbox_permissions: 'danger-full-access', justification: 'need' }, { signal: ac.signal } as never))
  emit(cid, 3, {
    emptySpName: emptySpErr.name,
    unavailName: unavailErr.name,
    unavailHasNoSandbox: unavailErr.message.includes('not available in this composition'),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  case1ErrorsAndImageError()
  await case2DiffAndMetaHelpers()
  await case3TargetMutationAndSandbox()
  console.log('ALL_SPEC_PASS|3')
}

void main()
