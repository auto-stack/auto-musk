import { Context } from './rc/vendor/cordis/src/index.ts'
import * as Present from './rc/packages/deliverables/tool-present/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function captureSyncErr(fn: () => unknown): string {
  try {
    fn()
    return ''
  } catch (e: unknown) {
    return e instanceof Error ? e.message : String(e)
  }
}

async function captureAsyncErr(fn: () => Promise<unknown>): Promise<{ name: string; code: string; msg: string }> {
  try {
    await fn()
    return { name: '', code: '', msg: '' }
  } catch (e: unknown) {
    if (e instanceof Error) {
      return { name: e.name, code: String((e as any).code ?? ''), msg: e.message }
    }
    return { name: '', code: '', msg: String(e) }
  }
}

function makeHarness(maxFiles: number, opts?: {
  openTurn?: number | null
  lastTurn?: number
  lstatMap?: Record<string, { type: string } | undefined>
  statMap?: Record<string, { type: string } | undefined>
  cwd?: string
}): { ctx: any; tool: any; events: any[]; signal: AbortController } {
  const ctx = new Context() as any
  const events: any[] = []
  let registered: any = undefined
  const signal = new AbortController()
  const cwd = opts?.cwd ?? '/work'
  ctx.provide('tools', { register(t: any) { registered = t } })
  ctx.provide('agents', {
    turnBoundaryOf() {
      return {
        openTurnStartSeq: opts?.openTurn === undefined ? 1 : opts.openTurn,
        lastTurn: opts?.lastTurn ?? 3,
      }
    },
  })
  ctx.provide('workingDirectory', {
    ensure: () => Promise.resolve(cwd),
  })
  ctx.provide('fs', {
    lstat: (p: string) => Promise.resolve(opts?.lstatMap?.[p]),
    resolve: (p: string) => Promise.resolve(p.startsWith('/') ? p : `${cwd}/${p}`),
    stat: (target: string) => Promise.resolve(opts?.statMap?.[target]),
    processPath: (target: string) => target,
  })
  Present.apply(ctx, { maxFiles })
  return { ctx, tool: registered, events, signal }
}

function makeExec(callId: string, events: any[], signal: AbortSignal, withAgent = true): any {
  return {
    callId,
    signal,
    ...(withAgent ? {
      agent: {
        session: {
          append(type: string, data: any) { events.push({ type, data }) },
        },
      },
    } : {}),
  }
}

async function case1(): Promise<void> {
  const id = 'case_1_config_validation_and_render'
  const bad0 = captureSyncErr(() => Present.apply(new Context() as any, { maxFiles: 0 }))
  const badFloat = captureSyncErr(() => Present.apply(new Context() as any, { maxFiles: 1.5 }))
  const badInf = captureSyncErr(() => Present.apply(new Context() as any, { maxFiles: Number.POSITIVE_INFINITY }))
  const h = makeHarness(2)
  const rendered = h.tool.output.render({ files: [] }, {
    turn: 3,
    files: [{ path: '/work/a.pdf', description: 'A' }, { path: '/work/b.xlsx' }],
  })
  emit(id, 1, 'plugin_meta_and_validation', {
    name: Present.name,
    inject: Present.inject,
    bad_zero: bad0.includes('positive integer maxFiles'),
    bad_float: badFloat.includes('positive integer maxFiles'),
    bad_inf: badInf.includes('positive integer maxFiles'),
  })
  emit(id, 2, 'tool_def_and_render', {
    tool_name: h.tool.name,
    rendered,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_present_commit_and_error_suppression'
  const h = makeHarness(2, {
    lstatMap: { 'a.docx': { type: 'file' }, '/abs/b.txt': { type: 'file' } },
    statMap: { '/work/a.docx': { type: 'file' }, '/abs/b.txt': { type: 'file' } },
  })
  const exec1 = makeExec('call-1', h.events, h.signal.signal)
  const res1 = await h.tool.execute({
    files: [{ path: 'a.docx', description: 'Doc' }, { path: '/abs/b.txt' }],
  }, exec1)
  h.ctx.emit('tools/result', exec1, { isError: false })
  emit(id, 1, 'happy_commit', {
    result: res1,
    events_len: h.events.length,
    event_type: h.events[0]?.type,
    event_data: h.events[0]?.data,
  })

  const exec2 = makeExec('call-2', h.events, h.signal.signal)
  await h.tool.execute({ files: [{ path: 'a.docx' }] }, exec2)
  h.ctx.emit('tools/result', exec2, { isError: true })
  // Second emission for the same exec must be a no-op (popped on first).
  h.ctx.emit('tools/result', exec2, { isError: false })
  emit(id, 2, 'error_suppresses_and_pops', {
    events_len_after_error_and_retry: h.events.length,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_context_and_arg_rejections'
  const h = makeHarness(2)
  const noAgent = await captureAsyncErr(() => h.tool.execute({ files: [{ path: 'a' }] }, makeExec('c1', h.events, h.signal.signal, false)))
  const hClosed = makeHarness(2, { openTurn: null })
  const closedTurn = await captureAsyncErr(() => hClosed.tool.execute({ files: [{ path: 'a' }] }, makeExec('c2', hClosed.events, hClosed.signal.signal)))
  emit(id, 1, 'context_unavailable', {
    no_agent_name: noAgent.name,
    no_agent_code: noAgent.code,
    closed_name: closedTurn.name,
    closed_code: closedTurn.code,
  })

  const emptyList = await captureAsyncErr(() => h.tool.execute({ files: [] }, makeExec('c3', h.events, h.signal.signal)))
  const tooMany = await captureAsyncErr(() => h.tool.execute({ files: [{ path: 'a' }, { path: 'b' }, { path: 'c' }] }, makeExec('c4', h.events, h.signal.signal)))
  const blankPath = await captureAsyncErr(() => h.tool.execute({ files: [{ path: '   ' }] }, makeExec('c5', h.events, h.signal.signal)))
  emit(id, 2, 'arg_rejections', {
    empty_code: emptyList.code,
    empty_msg: emptyList.msg.includes('1 to 2 files'),
    too_many_code: tooMany.code,
    blank_code: blankPath.code,
    blank_msg: blankPath.msg.includes('non-empty file path'),
  })
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_fs_and_abort_rejections'
  const h = makeHarness(2, {
    lstatMap: { sym: { type: 'symlink' }, ok: { type: 'file' }, replaced: { type: 'file' } },
    statMap: { '/work/replaced': { type: 'directory' }, '/work/ok': { type: 'file' } },
  })
  const symErr = await captureAsyncErr(() => h.tool.execute({ files: [{ path: 'sym' }] }, makeExec('c1', h.events, h.signal.signal)))
  const missErr = await captureAsyncErr(() => h.tool.execute({ files: [{ path: 'missing' }] }, makeExec('c2', h.events, h.signal.signal)))
  const repErr = await captureAsyncErr(() => h.tool.execute({ files: [{ path: 'replaced' }] }, makeExec('c3', h.events, h.signal.signal)))
  emit(id, 1, 'fs_rejections', {
    sym_name: symErr.name,
    sym_code: symErr.code,
    miss_name: missErr.name,
    miss_code: missErr.code,
    rep_name: repErr.name,
    rep_code: repErr.code,
  })

  const abortedCtrl = new AbortController()
  abortedCtrl.abort()
  const abErr = await captureAsyncErr(() => h.tool.execute({ files: [{ path: 'ok' }] }, makeExec('c4', h.events, abortedCtrl.signal)))
  emit(id, 2, 'abort_before_commit', {
    aborted_rejected: abErr.msg.length > 0,
    events_len: h.events.length,
  })
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

void main()
