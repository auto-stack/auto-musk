// Behavioral trace probe for PLAN-194 (`@deepseek-ai/dsh-tool-fs` Slice 4/4: 21/21 closure).
import { FsError } from '@deepseek-ai/dsh-fs'
import { Config, apply, inject, name } from './rc/packages/fs/tool-fs/src/index.ts'
import { formatWriteOutput, parseWriteArgs } from './rc/packages/fs/tool-fs/src/write.ts'
import { formatEditOutput, parseEditArgs } from './rc/packages/fs/tool-fs/src/edit.ts'

function emit(caseId: string, step: number, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, op: caseId, step, ...fields })}`)
}

function captureErr(fn: () => unknown): { name: string; message: string } {
  try {
    fn()
    return { name: 'NONE', message: 'NO_ERROR' }
  } catch (err) {
    const e = err as { name?: string; message?: string }
    return { name: String(e?.name ?? 'Error'), message: String(e?.message ?? err) }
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

function makeFakeCtx() {
  const tools = new Map<string, Record<string, (...args: unknown[]) => unknown>>()
  const sections: Array<{ name: string; text: string }> = []
  const emitted: string[] = []
  const injected: string[][] = []
  const ctx = {
    emit: (ev: string) => { emitted.push(ev) },
    waterfall: async (ev: string, t: { displayPath: string }, _e: unknown, next: () => unknown) => {
      if (ev === 'fs/edit-intent' && t.displayPath === 'unread.txt') {
        throw new FsError('not observed', 'FS_NOT_OBSERVED')
      }
      return next()
    },
    inject: (deps: string[], fn: (c: unknown) => void) => {
      injected.push([...deps])
      fn(ctx)
    },
    get: () => undefined,
    workingDirectory: { ensure: async () => '/wd' },
    systemPrompt: {
      getSectionOrder: () => 20,
      section: (s: { name: string; text: (a: { scope: unknown }) => string }) => {
        sections.push({ name: s.name, text: s.text({ scope: 's1' }) })
      },
    },
    tools: {
      register: (def: Record<string, (...args: unknown[]) => unknown> & { name: string }) => {
        tools.set(def.name, def)
      },
      get: (n: string) => tools.get(n),
    },
    fs: {
      sandboxMode: undefined,
      resolve: async (req: string) => ({ displayPath: req }),
      processPath: (t: { displayPath: string }) => `/root/${t.displayPath}`,
      writeText: async (_t: unknown, content: string) => ({ version: 'v2', operation: 'create', before: null, after: content }),
      editText: async () => ({ version: 'v3', before: 'a\nb\n', after: 'a\nB\n' }),
    },
  }
  return { ctx, tools, sections, emitted, injected }
}

async function case1PluginConfigAndValidation(): Promise<void> {
  const cid = 'case_1_plugin_config_and_validation'
  const resolved = Config({})
  const badLimit = captureErr(() => apply({} as never, { ...resolved, readLimit: 0 }))
  const badMaxBytes = captureErr(() => apply({} as never, { ...resolved, readMaxBytes: 1.5 }))
  emit(cid, 1, {
    pluginName: name,
    inject: [...inject],
    defaults: resolved,
    badLimitMsg: badLimit.message,
    badMaxBytesMsg: badMaxBytes.message,
  })

  const fake = makeFakeCtx()
  apply(fake.ctx as never, { ...resolved, applyPatch: true })
  emit(cid, 2, {
    toolNames: [...fake.tools.keys()].sort(),
    injected: fake.injected,
    sectionCount: fake.sections.length,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2WriteTool(): Promise<void> {
  const cid = 'case_2_write_tool'
  const parsed = parseWriteArgs({ file_path: 'a.txt', content: '' })
  const blankErr = captureErr(() => parseWriteArgs({ file_path: '   ', content: 'x' }))
  const fmtCreate = formatWriteOutput('/root/a.txt', { operation: 'create' })
  const fmtUpdate = formatWriteOutput('/root/a.txt', { operation: 'update' })
  emit(cid, 1, { parsed, blankErrName: blankErr.name, fmtCreate, fmtUpdate })

  const fake = makeFakeCtx()
  apply(fake.ctx as never, Config({}))
  const wTool = fake.tools.get('write')!
  const exec = { signal: new AbortController().signal }
  const out = await wTool.execute({ file_path: 'new.txt', content: 'hello' }, exec)
  const presCall = wTool.presentCall({ file_path: 'new.txt', content: 'hello' })
  const presRes = wTool.presentResult({ file_path: 'new.txt', content: 'hello' }, { isError: false, content: [], meta: { operation: 'create', path: '/root/new.txt', diffs: [] } })
  emit(cid, 2, { out, presCall, presRes, emittedCount: fake.emitted.length })
  console.log(`CASE_PASS|${cid}`)
}

async function case3EditTool(): Promise<void> {
  const cid = 'case_3_edit_tool'
  const parsed = parseEditArgs({ file_path: 'e.txt', old_string: 'a', new_string: 'b' })
  const sameErr = captureErr(() => parseEditArgs({ file_path: 'e.txt', old_string: 'x', new_string: 'x' }))
  const emptyOldErr = captureErr(() => parseEditArgs({ file_path: 'e.txt', old_string: '', new_string: 'x' }))
  const fmtSingle = formatEditOutput('/root/e.txt', false)
  const fmtAll = formatEditOutput('/root/e.txt', true)
  emit(cid, 1, { parsed, sameErrName: sameErr.name, emptyOldErrName: emptyOldErr.name, fmtSingle, fmtAll })

  const fake = makeFakeCtx()
  apply(fake.ctx as never, Config({}))
  const eTool = fake.tools.get('edit')!
  const exec = { signal: new AbortController().signal }
  const out = await eTool.execute({ file_path: 'e.txt', old_string: 'b', new_string: 'B' }, exec)
  const unreadErr = await captureAsyncErr(() => eTool.execute({ file_path: 'unread.txt', old_string: 'a', new_string: 'b' }, exec) as Promise<unknown>)
  const presCall = eTool.presentCall({ file_path: 'e.txt', old_string: 'b', new_string: 'B' })
  emit(cid, 2, {
    out,
    unreadCode: unreadErr.code,
    unreadHasRead: unreadErr.message.includes('read the file'),
    presCall,
    emittedCount: fake.emitted.length,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1PluginConfigAndValidation()
  await case2WriteTool()
  await case3EditTool()
  console.log('ALL_SPEC_PASS|3')
}

void main()
