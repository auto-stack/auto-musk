// Behavioral trace probe for PLAN-165 (`@deepseek-ai/dsh-tool-str-replace-editor`).
import { Context } from '@deepseek-ai/cordis'
import { FsError } from '@deepseek-ai/dsh-fs'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import * as Editor from '@deepseek-ai/dsh-tool-str-replace-editor'

const SIGNAL = new AbortController().signal

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function captureErr(fn: () => unknown): { name: string; code?: string; message: string } | null {
  try {
    fn()
    return null
  } catch (err) {
    const e = err as { name?: string; code?: string; message?: string }
    return {
      name: e.name ?? 'Error',
      ...(e.code === undefined ? {} : { code: e.code }),
      message: e.message ?? String(err),
    }
  }
}

async function captureAsyncErr(fn: () => Promise<unknown>): Promise<{ name: string; code?: string; message: string } | null> {
  try {
    await fn()
    return null
  } catch (err) {
    const e = err as { name?: string; code?: string; message?: string }
    return {
      name: e.name ?? 'Error',
      ...(e.code === undefined ? {} : { code: e.code }),
      message: e.message ?? String(err),
    }
  }
}

interface FakeFile {
  type: 'file' | 'directory'
  content: string
  version: number
}

function makeFakeFs(initial: Record<string, FakeFile>, sandboxMode?: 'read-only' | 'workspace-write') {
  const files = new Map<string, FakeFile>(Object.entries(initial))
  const observed: Array<{ path: string; kind: string; version?: number }> = []
  let nextVer = 10
  const makeTarget = (p: string) => ({ displayPath: p, canonicalPath: p })
  return {
    observed,
    files,
    service: {
      sandboxMode,
      async resolve(p: string) { return makeTarget(p) },
      async stat(t: { displayPath: string }) {
        const f = files.get(t.displayPath)
        return f === undefined ? undefined : { type: f.type, version: f.version, size: f.content.length }
      },
      async readText(t: { displayPath: string }) {
        const f = files.get(t.displayPath)
        if (f === undefined) throw new FsError(`missing ${t.displayPath}`, 'FS_NOT_FOUND')
        return f.content
      },
      async writeText(t: { displayPath: string }, content: string) {
        if (sandboxMode === 'read-only' && t.displayPath.startsWith('/denied/')) {
          throw new FsError('blocked', 'FS_SANDBOX_DENIED')
        }
        const ver = nextVer++
        files.set(t.displayPath, { type: 'file', content, version: ver })
        return { version: ver }
      },
      async listDir(t: { displayPath: string }) {
        const prefix = t.displayPath.endsWith('/') ? t.displayPath : t.displayPath + '/'
        const seen = new Set<string>()
        const out: Array<{ name: string; type: 'file' | 'directory'; target: { displayPath: string; canonicalPath: string } }> = []
        for (const [k, v] of files.entries()) {
          if (!k.startsWith(prefix)) continue
          const rest = k.slice(prefix.length)
          const slash = rest.indexOf('/')
          const name = slash < 0 ? rest : rest.slice(0, slash)
          if (name.length === 0 || seen.has(name)) continue
          seen.add(name)
          const childPath = prefix + name
          out.push({
            name,
            type: slash < 0 ? v.type : 'directory',
            target: makeTarget(childPath),
          })
        }
        return out
      },
    },
  }
}

async function mountEditor(initial: Record<string, FakeFile>, cfg: Editor.Config = {}, sandboxMode?: 'read-only' | 'workspace-write') {
  const ctx = new Context()
  await ctx.plugin(SystemPrompt, { personaPrefix: '' })
  await ctx.plugin(ToolRuntime)
  const fs = makeFakeFs(initial, sandboxMode)
  ctx.provide('fs', fs.service as never)
  if (sandboxMode !== undefined) {
    ctx.provide('sandboxPolicy', { resolve: () => ({ mode: sandboxMode }) } as never)
  }
  ctx.on('fs/observed', (target, obs) => {
    fs.observed.push({ path: (target as { displayPath: string }).displayPath, kind: obs.kind, ...(obs.kind === 'present' ? { version: obs.version } : {}) })
  })
  await ctx.plugin(Editor, cfg)
  const tool = ctx.tools.get('str_replace_editor')!
  const exec = { callId: 'c1', signal: SIGNAL }
  return { ctx, fs, tool, exec }
}

async function case1(): Promise<void> {
  const cid = 'case_1_config_and_view_operations'
  const badMax = captureErr(() => Editor.apply({} as never, { maxOutputChars: 0 }))
  const badDesc = captureErr(() => Editor.apply({} as never, { description: '  \t ' }))

  const { fs, tool, exec } = await mountEditor({
    '/repo': { type: 'directory', content: '', version: 1 },
    '/repo/a.txt': { type: 'file', content: 'line1\nline2\nline3', version: 2 },
    '/repo/.hidden': { type: 'file', content: 'secret', version: 3 },
    '/repo/node_modules/pkg.js': { type: 'file', content: 'skip', version: 4 },
    '/repo/sub/b.txt': { type: 'file', content: 'sub', version: 5 },
    '/repo/sub/deep/c.txt': { type: 'file', content: 'deep', version: 6 },
    '/repo/long.txt': { type: 'file', content: '0123456789abcdef', version: 7 },
  }, { maxOutputChars: 120 })

  const viewRange = await tool.execute({ command: 'view', path: '/repo/a.txt', view_range: [2, -1], file_text: null }, exec as never)
  const badRange = await captureAsyncErr(() => tool.execute({ command: 'view', path: '/repo/a.txt', view_range: [3, 2] }, exec as never))
  const dirList = await tool.execute({ command: 'view', path: '/repo' }, exec as never)
  const relErr = await captureAsyncErr(() => tool.execute({ command: 'view', path: 'repo/a.txt' }, exec as never))
  const clipped = await tool.execute({ command: 'view', path: '/repo/long.txt' }, exec as never)
  const missingErr = await captureAsyncErr(() => tool.execute({ command: 'view', path: '/repo/missing.txt' }, exec as never))

  emit(cid, 1, 'config_and_metadata', {
    name: Editor.name,
    inject: Editor.inject,
    defaultMax: Editor.Config({}).maxOutputChars,
    badMaxMsg: badMax?.message ?? null,
    badDescMsg: badDesc?.message ?? null,
    relErrCode: relErr?.name ?? null,
    badRangeOk: badRange !== null && badRange.message.includes('larger or equal'),
    missingCode: missingErr?.code ?? null,
  })
  emit(cid, 2, 'view_file_dir_and_clip', {
    viewRange,
    dirList,
    clippedHasMarker: String(clipped).includes('<response clipped>'),
    observedPaths: fs.observed.map(o => `${o.kind}:${o.path}`),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_create_replace_insert_and_errors'
  const { fs, tool, exec } = await mountEditor({
    '/repo/edit.txt': { type: 'file', content: 'alpha\nbeta\nalpha\ngamma', version: 1 },
    '/repo/uniq.txt': { type: 'file', content: 'one\ntwo\nthree', version: 2 },
  })

  const created = await tool.execute({ command: 'create', path: '/repo/new.txt', file_text: 'hello' }, exec as never)
  const createDup = await captureAsyncErr(() => tool.execute({ command: 'create', path: '/repo/new.txt', file_text: 'dup' }, exec as never))
  const nullNew = await captureAsyncErr(() => tool.execute({ command: 'str_replace', path: '/repo/uniq.txt', old_str: 'two', new_str: null }, exec as never))
  const ambig = await captureAsyncErr(() => tool.execute({ command: 'str_replace', path: '/repo/edit.txt', old_str: 'alpha', new_str: 'ALPHA' }, exec as never))
  const notFound = await captureAsyncErr(() => tool.execute({ command: 'str_replace', path: '/repo/uniq.txt', old_str: 'zzz' }, exec as never))
  const replaced = await tool.execute({ command: 'str_replace', path: '/repo/uniq.txt', old_str: 'two' }, exec as never)
  const afterReplace = fs.files.get('/repo/uniq.txt')?.content
  const inserted = await tool.execute({ command: 'insert', path: '/repo/uniq.txt', insert_line: 1, new_str: 'INS' }, exec as never)
  const afterInsert = fs.files.get('/repo/uniq.txt')?.content
  const badInsertLine = await captureAsyncErr(() => tool.execute({ command: 'insert', path: '/repo/uniq.txt', insert_line: 99, new_str: 'X' }, exec as never))
  const badFloatLine = await captureAsyncErr(() => tool.execute({ command: 'insert', path: '/repo/uniq.txt', insert_line: 1.5, new_str: 'X' }, exec as never))

  emit(cid, 1, 'create_and_replace_errors', {
    created,
    createDupCode: createDup?.code ?? null,
    nullNewName: nullNew?.name ?? null,
    ambigCode: ambig?.code ?? null,
    ambigHasLines: ambig?.message.includes('[1, 3]') ?? false,
    notFoundCode: notFound?.code ?? null,
  })
  emit(cid, 2, 'replace_delete_and_insert', {
    replaced,
    afterReplace,
    inserted,
    afterInsert,
    badInsertName: badInsertLine?.name ?? null,
    badFloatOk: badFloatLine !== null && badFloatLine.message.includes('parameter: 1.5.'),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_sandbox_denial_and_present_call'
  const { tool, exec } = await mountEditor({}, {}, 'read-only')
  const denied = await captureAsyncErr(() => tool.execute({ command: 'create', path: '/denied/f.txt', file_text: 'x' }, exec as never))
  const presentView = tool.presentCall?.({ command: 'view', path: '/repo/a.txt' })
  const presentCreate = tool.presentCall?.({ command: 'create', path: '/repo/a.txt', file_text: 'hi' })
  const presentReplace = tool.presentCall?.({ command: 'str_replace', path: '/repo/a.txt', old_str: 'a', new_str: 'b' })
  const presentInsert = tool.presentCall?.({ command: 'insert', path: '/repo/a.txt', insert_line: 0, new_str: 'top' })

  const missingPolicyErr = await captureAsyncErr(async () => {
    const ctx = new Context()
    await ctx.plugin(SystemPrompt, { personaPrefix: '' })
    await ctx.plugin(ToolRuntime)
    ctx.provide('fs', makeFakeFs({}, 'workspace-write').service as never)
    await ctx.plugin(Editor, {})
  })

  emit(cid, 1, 'sandbox_errors', {
    deniedCode: denied?.code ?? null,
    deniedMessage: denied?.message ?? null,
    missingPolicyHasMsg: missingPolicyErr?.message.includes('ctx.sandboxPolicy is missing') ?? false,
  })
  emit(cid, 2, 'present_call_views', {
    presentView,
    presentCreate,
    presentReplace,
    presentInsert,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  console.log('ALL_SPEC_PASS|3')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
