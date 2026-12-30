// Behavioral trace probe for PLAN-193 (`@deepseek-ai/dsh-tool-fs` Slice 3/4: 18/21 files).
import { FsError } from '@deepseek-ai/dsh-fs'
import { executePatch } from './rc/packages/fs/tool-fs/src/patch/index.ts'
import { patchPresentationMeta, patchStopped, patchToolValue, renderPatch } from './rc/packages/fs/tool-fs/src/apply-patch-output.ts'
import { presentPatchCall, presentPatchResult } from './rc/packages/fs/tool-fs/src/apply-patch-presentation.ts'
import { applyApplyPatchTool } from './rc/packages/fs/tool-fs/src/apply-patch.ts'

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

function makeFakeCtx() {
  const files = new Map<string, { text: string; version: string }>()
  files.set('a.txt', { text: 'one\ntwo\n', version: 'v1' })
  files.set('old.txt', { text: 'alpha\n', version: 'v1' })
  files.set('del.txt', { text: 'bye\n', version: 'v1' })
  const emitted: string[] = []
  let seq = 1
  const ctx = {
    emit: (ev: string) => { emitted.push(ev) },
    waterfall: async (_ev: string, _t: unknown, _e: unknown, next: () => unknown) => next(),
    workingDirectory: { ensure: async () => '/wd' },
    fs: {
      resolve: async (req: string) => ({ targetKey: req, displayPath: req }),
      processPath: (t: { displayPath: string }) => `/root/${t.displayPath}`,
      stat: async (t: { targetKey: string }) => {
        const f = files.get(t.targetKey)
        return f ? { type: 'file', size: f.text.length, version: f.version } : undefined
      },
      lstat: async (req: string) => (req === 'sym.txt' ? { type: 'symlink' } : undefined),
      readText: async (t: { targetKey: string }) => {
        const f = files.get(t.targetKey)
        if (!f) throw new FsError('missing', 'FS_NOT_FOUND')
        return f.text
      },
      writeText: async (t: { targetKey: string }, content: string) => {
        const before = files.get(t.targetKey)?.text ?? null
        const version = `v${++seq}`
        files.set(t.targetKey, { text: content, version })
        return { version, before, after: content }
      },
      patchText: async (t: { targetKey: string }) => {
        const f = files.get(t.targetKey)!
        const before = f.text
        const after = before.replace('two', 'TWO')
        const version = `v${++seq}`
        files.set(t.targetKey, { text: after, version })
        return { version, before, after }
      },
      deleteFile: async (t: { targetKey: string }) => {
        const before = files.get(t.targetKey)?.text ?? ''
        files.delete(t.targetKey)
        return { before }
      },
      moveFile: async (src: { targetKey: string }, dst: { targetKey: string }) => {
        const s = files.get(src.targetKey)!
        const after = s.text.replace('alpha', 'ALPHA')
        const version = `v${++seq}`
        files.set(dst.targetKey, { text: after, version })
        files.delete(src.targetKey)
        return { destination: { version, before: null, after }, sourceDeleted: true, sourceBefore: s.text }
      },
    },
    systemPrompt: {
      getSectionOrder: () => 40,
      section: () => {},
    },
    tools: {
      map: new Map<string, Record<string, (...args: unknown[]) => unknown>>(),
      register(def: Record<string, (...args: unknown[]) => unknown> & { name: string }) {
        this.map.set(def.name, def)
      },
      get(name: string) {
        return this.map.get(name)
      },
    },
  }
  const sandbox = {
    escalationModes: [],
    schemaFields: () => ({}),
    resolvePolicy: async () => undefined,
    mapError: (err: unknown) => err,
  }
  return { ctx, sandbox, emitted }
}

async function case1SyntaxAndPresentation(): Promise<void> {
  const cid = 'case_1_syntax_and_presentation'
  const { ctx, sandbox } = makeFakeCtx()
  const exec = { signal: new AbortController().signal }
  const syn = await executePatch(ctx as never, sandbox as never, exec as never, { patch: 'bad patch', sandboxPolicy: undefined })
  const synErr = captureErr(() => patchToolValue(syn))
  emit(cid, 1, {
    synPhase: syn.phase,
    synErrName: synErr.name,
    synErrCode: synErr.code,
  })

  const patchTxt = [
    '*** Begin Patch',
    '*** Add File: new.txt',
    '+hello',
    '*** Update File: a.txt',
    '*** Move to: b.txt',
    '@@',
    ' one',
    '-two',
    '+TWO',
    '*** Delete File: del.txt',
    '*** End Patch',
  ].join('\n')
  const callView = presentPatchCall(patchTxt)
  const delOnlyView = presentPatchCall('*** Begin Patch\n*** Update File: trim.txt\n@@\n-drop\n*** End Patch')
  const badView = presentPatchCall('not a patch')
  const resView = presentPatchResult({ isError: false, content: [], meta: { diffs: [{ path: '/root/a.txt', oldText: 'two', newText: 'TWO' }], stopped: true } } as never)
  emit(cid, 2, {
    callTitle: callView?.title ?? null,
    callLocCount: callView?.locations.length ?? -1,
    callDiffCount: callView?.diffs.length ?? -1,
    delOnlyNewText: delOnlyView?.diffs[0]?.newText ?? null,
    badView: badView ?? null,
    resTitle: resView?.title ?? null,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2PreflightRefusals(): Promise<void> {
  const cid = 'case_2_preflight_refusals'
  const { ctx, sandbox } = makeFakeCtx()
  const exec = { signal: new AbortController().signal }
  const symPatch = '*** Begin Patch\n*** Delete File: sym.txt\n*** End Patch'
  const symRep = await executePatch(ctx as never, sandbox as never, exec as never, { patch: symPatch, sandboxPolicy: undefined })
  const symErr = captureErr(() => patchToolValue(symRep))
  emit(cid, 1, {
    symPhase: symRep.phase,
    symErrName: symErr.name,
    symErrCode: symErr.code,
  })

  const misPatch = '*** Begin Patch\n*** Update File: a.txt\n@@\n-nope\n+yes\n*** End Patch'
  const misRep = await executePatch(ctx as never, sandbox as never, exec as never, { patch: misPatch, sandboxPolicy: undefined })
  emit(cid, 2, {
    misPhase: misRep.phase,
    misCode: misRep.phase === 'preflight' ? misRep.refusals[0].failure.code : 'NONE',
    misHunkLine: misRep.phase === 'preflight' ? misRep.refusals[0].failure.hunkLine ?? -1 : -1,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3CommitAndTool(): Promise<void> {
  const cid = 'case_3_commit_and_tool'
  const { ctx, sandbox, emitted } = makeFakeCtx()
  const exec = { signal: new AbortController().signal }
  const okPatch = [
    '*** Begin Patch',
    '*** Add File: created.txt',
    '+hi',
    '*** Update File: a.txt',
    '@@',
    ' one',
    '-two',
    '+TWO',
    '*** Update File: old.txt',
    '*** Move to: moved.txt',
    '@@',
    '-alpha',
    '+ALPHA',
    '*** Delete File: del.txt',
    '*** End Patch',
  ].join('\n')
  applyApplyPatchTool(ctx as never, sandbox as never)
  const tool = ctx.tools.get('apply_patch')!
  const val = await tool.execute({ input: okPatch }, exec) as ReturnType<typeof patchToolValue>
  const rendered = renderPatch(val)
  const meta = patchPresentationMeta(val)
  emit(cid, 1, {
    stopped: patchStopped(val),
    rendered,
    metaStopped: meta.stopped,
    metaDiffPaths: meta.diffs.map(d => d.path),
    emittedCount: emitted.length,
  })

  const emptyVal = patchToolValue({ phase: 'commit', outcomes: [], affectedPaths: [], cancelled: false })
  const stoppedVal = patchToolValue({
    phase: 'commit',
    cancelled: false,
    affectedPaths: ['/root/a.txt'],
    outcomes: [
      { status: 'completed', operation: { index: 0, kind: 'update', path: 'a.txt', patchLine: 2 }, changes: [{ path: '/root/a.txt', before: 'a', after: 'b' }] },
      { status: 'failed', operation: { index: 1, kind: 'move', path: 's.txt', destination: 'd.txt', patchLine: 5 }, failure: { code: 'FS_IO_ERROR', message: 'disk full' }, changes: [{ path: '/root/d.txt', before: null, after: 'x' }] },
      { status: 'skipped', operation: { index: 2, kind: 'delete', path: 'z.txt', patchLine: 9 } },
    ],
  })
  emit(cid, 2, {
    emptyRendered: renderPatch(emptyVal),
    stoppedFlag: patchStopped(stoppedVal),
    stoppedRendered: renderPatch(stoppedVal),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1SyntaxAndPresentation()
  await case2PreflightRefusals()
  await case3CommitAndTool()
  console.log('ALL_SPEC_PASS|3')
}

void main()
