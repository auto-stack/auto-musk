import { Context } from './rc/vendor/cordis/src/index.ts'
import { remoteErrorOf, remoteMethods } from './rc/packages/typert/protocol/src/index.ts'
import { BrowserTerminal } from './rc/packages/api/terminal-controller/src/terminal.ts'
import { AgentTerminalError } from './rc/packages/api/terminal-controller/src/agent.ts'
import { TerminalController } from './rc/packages/api/terminal-controller/src/index.ts'
import type { TerminalInput } from './rc/packages/api/terminal-controller/src/types.ts'

function emit(cid: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: cid, step, op, ...fields })}`)
}

async function flush(): Promise<void> {
  for (let i = 0; i < 30; i += 1) await Promise.resolve()
}

function defer<T>() {
  let resolve!: (v: T) => void
  const promise = new Promise<T>((r) => { resolve = r })
  return { promise, resolve }
}

function makeQueue<T>() {
  const q: Array<IteratorResult<T>> = []
  let wake: (() => void) | undefined
  let ended = false
  const push = (v: T) => { q.push({ done: false, value: v }); wake?.(); wake = undefined }
  const end = () => { ended = true; q.push({ done: true, value: undefined }); wake?.(); wake = undefined }
  const iter = {
    return: async () => { end(); return { done: true as const, value: undefined } },
    [Symbol.asyncIterator]: () => ({
      next: async (): Promise<IteratorResult<T>> => {
        while (q.length === 0 && !ended) await new Promise<void>((r) => { wake = r })
        return q.shift() ?? { done: true, value: undefined }
      },
      return: async () => { end(); return { done: true as const, value: undefined } },
    }),
  }
  return { iter, push, end }
}

function makePty(pid = 101) {
  const out = makeQueue<Uint8Array>()
  const done = defer<{ exitCode: number }>()
  const writes: string[] = []
  const signals: string[] = []
  const resizes: string[] = []
  let terminated = 0
  return {
    writes, signals, resizes, out, done,
    getTerminated: () => terminated,
    handle: {
      pid,
      output: out.iter,
      done: done.promise,
      write: async (d: string) => { writes.push(d) },
      resize: async (c: number, r: number) => { resizes.push(`${c}x${r}`) },
      signalForeground: async (s: string) => { signals.push(s); return pid },
      inspectForeground: async () => undefined,
      inspectActivity: async () => ({ state: 'busy', revision: 1 }),
      terminate: async () => { terminated += 1; out.end(); done.resolve({ exitCode: 0 }) },
    },
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_terminal_utf8_attach_and_control'
  const pty = makePty(201)
  const term = new BrowserTerminal(
    pty.handle as never,
    { id: 't1', title: 'sh', shell: { path: '/bin/sh', args: ['-i'], name: 'sh' }, cwd: '/ws', cols: 40, rows: 10, state: 'running', exitCode: null, origin: 'agent', control: 'agent' } as never,
    100,
    64 * 1024,
  )
  // BOM + split UTF-8 '终' (E7 BB 88)
  const rev0 = term.revision
  pty.out.push(new Uint8Array([0xEF, 0xBB, 0xBF, 0xE7, 0xBB]))
  await term.changed(rev0, new AbortController().signal)
  const rev1 = term.revision
  pty.out.push(new Uint8Array([0x88]))
  await term.changed(rev1, new AbortController().signal)
  await term.drain()
  const page = term.readScreen({ offset: 0, count: 5, maxBytes: 1024 })
  emit(cid, 1, 'split_utf8_and_bom', {
    hasBom: page.text.startsWith('\uFEFF'),
    hasZhong: page.text.includes('终'),
  })

  const q1 = makeQueue<TerminalInput>()
  const q2 = makeQueue<TerminalInput>()
  const limits = { maxInputBytes: 1024, maxCols: 200, maxRows: 100 }
  const it1 = term.attach(q1.iter, limits, new AbortController().signal)[Symbol.asyncIterator]()
  const b1 = (await it1.next()).value!
  const it2 = term.attach(q2.iter, limits, new AbortController().signal)[Symbol.asyncIterator]()
  const b2 = (await it2.next()).value!
  const s1After = (await it1.next()).value! // state frame: writable becomes false

  q1.push({ type: 'write', sequence: 1, data: 'old' })
  const ack1 = (await it1.next()).value!
  q2.push({ type: 'write', sequence: 1, data: 'hi', typed: true })
  const stTakeover = (await it2.next()).value!
  const ack2 = (await it2.next()).value!
  q2.push({ type: 'resize', sequence: 2, cols: 60, rows: 20 })
  const stResize = (await it2.next()).value!
  const ack3 = (await it2.next()).value!
  await it1.return?.()
  await it2.return?.()
  await term.dispose()
  emit(cid, 2, 'attach_control_and_takeover', {
    b1Writable: b1.type === 'snapshot' ? b1.writable : null,
    s1WritableAfterB2: s1After.type === 'state' ? s1After.writable : null,
    b2Writable: b2.type === 'snapshot' ? b2.writable : null,
    ack1Refusal: ack1.type === 'ack' ? ack1.refusal : '',
    ctrlAfterTyped: stTakeover.type === 'state' ? stTakeover.info.control : '',
    ack2Type: ack2.type,
    resizedCols: stResize.type === 'state' ? stResize.info.cols : 0,
    ack3Type: ack3.type,
    writes: pty.writes,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_terminal_screen_mark_exit_and_close'
  const pty = makePty(202)
  const term = new BrowserTerminal(
    pty.handle as never,
    { id: 't2', title: 'sh', shell: { path: '/bin/sh', args: ['-i'], name: 'sh' }, cwd: '/ws', cols: 40, rows: 10, state: 'running', exitCode: null, origin: 'user', control: 'user' } as never,
    100,
    64 * 1024,
  )
  const rev0 = term.revision
  pty.out.push(new TextEncoder().encode('before\r\n'))
  await term.changed(rev0, new AbortController().signal)
  await term.drain()
  const mark = term.markScreen()
  const rev1 = term.revision
  pty.out.push(new TextEncoder().encode('after\r\n'))
  await term.changed(rev1, new AbortController().signal)
  await term.drain()
  const marked = mark.lines()
  mark.dispose()
  emit(cid, 1, 'screen_mark_and_drain', {
    markedLines: marked.lines,
    markedTrunc: marked.truncated,
  })

  const q = makeQueue<TerminalInput>()
  const it = term.attach(q.iter, { maxInputBytes: 1024, maxCols: 200, maxRows: 100 }, new AbortController().signal)[Symbol.asyncIterator]()
  await it.next()
  pty.out.end()
  pty.done.resolve({ exitCode: 7 })
  const exitFrame = (await it.next()).value!
  q.push({ type: 'write', sequence: 1, data: 'late' })
  const lateAck = (await it.next()).value!
  await it.return?.()
  await term.close()
  let closedCode = ''
  try {
    term.readScreen({ offset: 0, count: 5, maxBytes: 1024 })
  } catch (err) {
    closedCode = err instanceof AgentTerminalError ? err.code : ''
  }
  emit(cid, 2, 'exit_refusal_and_close_screen', {
    exitState: exitFrame.type === 'state' ? exitFrame.info.state : '',
    exitCode: exitFrame.type === 'state' ? exitFrame.info.exitCode : -1,
    exitWritable: exitFrame.type === 'state' ? exitFrame.writable : null,
    lateRefusal: lateAck.type === 'ack' ? lateAck.refusal : '',
    closedCode,
  })
  console.log(`CASE_PASS|${cid}`)
}

function makeFakeAgent(id: string, spawned: ReturnType<typeof makePty>[], rmCalls: string[]) {
  const ctx = new Context()
  const sub = {
    terminalEnvironment: async () => ({ platform: 'posix', defaultShell: '/bin/sh' }),
    resolveExecutable: async (p: string) => p.includes('bash') ? '/bin/bash' : '/bin/sh',
    spawnTerminal: async () => {
      const p = makePty(300 + spawned.length)
      spawned.push(p)
      return p.handle
    },
    spawn: (opts: { argv: string[] }) => {
      rmCalls.push(opts.argv.join(' '))
      return { done: Promise.resolve({ exitCode: 0, signal: null }) }
    },
  }
  ctx.provide('subprocess', sub as never)
  ctx.provide('sandboxPolicy', {} as never)
  ctx.provide('workingDirectory', {
    get: () => '/ws',
    ensure: async () => '/ws',
  } as never)
  ctx.provide('sandbox', {
    confine: async (argv: string[]) => ({ argv: ['/usr/bin/bwrap', ...argv] }),
  } as never)
  return { id, session: { id }, ctx }
}

async function case3(): Promise<void> {
  const cid = 'case_3_controller_create_rename_watch_and_limits'
  const ctx = new Context()
  const ctrl = new TerminalController(ctx, {
    shellCandidates: ['bash'],
    maxTerminals: 1,
    maxAgentTerminals: 1,
    maxCols: 200,
    maxRows: 100,
    scrollback: 100,
    maxBufferedBytes: 64 * 1024,
    maxInputBytes: 1024,
    disposeGraceMs: 100,
    unattendedTimeoutMs: 0,
    activityPollIntervalMs: 1000,
    cleanupRetryMs: 1000,
  })
  const desc = remoteMethods(ctrl).map((m) => `${m.method}:${m.mode ?? 'call'}`).sort()
  const spawned: ReturnType<typeof makePty>[] = []
  const rmCalls: string[] = []
  const agent = makeFakeAgent('s1', spawned, rmCalls)
  const env = ctrl.environment(agent as never, new AbortController().signal)
  const watcher = ctrl.watch('s1' as never, new AbortController().signal)[Symbol.asyncIterator]()
  const w0 = (await watcher.next()).value!
  const info1 = await ctrl.create(agent as never, { id: 'u1' as never, cols: 40, rows: 10 }, new AbortController().signal)
  const info1Again = await ctrl.create(agent as never, { id: 'u1' as never, cols: 40, rows: 10 }, new AbortController().signal)
  const w1 = (await watcher.next()).value!
  let limitCode = ''
  try {
    await ctrl.create(agent as never, { id: 'u2' as never, cols: 40, rows: 10 }, new AbortController().signal)
  } catch (err) {
    limitCode = remoteErrorOf(err)?.code ?? ''
  }
  emit(cid, 1, 'descriptors_env_create_and_limit', {
    desc,
    envCwd: env.cwd,
    w0Len: w0.length,
    sameId: info1.id === info1Again.id,
    w1Len: w1.length,
    limitCode,
  })

  ctrl.rename(agent as never, 'u1' as never, '  Main  ')
  const w2 = (await watcher.next()).value!
  await ctrl.close(agent as never, 'u1' as never)
  let closedCode = ''
  try {
    await ctrl.create(agent as never, { id: 'u1' as never, cols: 40, rows: 10 }, new AbortController().signal)
  } catch (err) {
    closedCode = remoteErrorOf(err)?.code ?? ''
  }
  await watcher.return?.()
  emit(cid, 2, 'rename_watch_and_permanent_close', {
    renamedTitle: w2[0]?.title,
    closedCode,
    listLenAfterClose: ctrl.list('s1' as never).length,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case4(): Promise<void> {
  const cid = 'case_4_controller_agent_open_confine_and_dispose'
  const ctx = new Context()
  const ctrl = new TerminalController(ctx, {
    shellCandidates: ['bash'],
    maxTerminals: 4,
    maxAgentTerminals: 1,
    maxCols: 200,
    maxRows: 100,
    scrollback: 100,
    maxBufferedBytes: 64 * 1024,
    maxInputBytes: 1024,
    disposeGraceMs: 100,
    unattendedTimeoutMs: 0,
    activityPollIntervalMs: 1000,
    cleanupRetryMs: 1000,
  })
  const spawned: ReturnType<typeof makePty>[] = []
  const rmCalls: string[] = []
  const agent = makeFakeAgent('s2', spawned, rmCalls)
  const h = await ctrl.openForAgent(agent as never, {
    title: '  agent-sh  ',
    cols: 40,
    rows: 10,
    policy: { mode: 'workspace-write' } as never,
    preferredShells: ['bash'],
  }, new AbortController().signal)
  let limitCode = ''
  try {
    await ctrl.openForAgent(agent as never, {
      title: 'extra',
      cols: 40,
      rows: 10,
      policy: { mode: 'danger-full-access' } as never,
      preferredShells: [],
    }, new AbortController().signal)
  } catch (err) {
    limitCode = remoteErrorOf(err)?.code ?? ''
  }
  await h.write('ls\n')
  const sigPg = await h.signal('SIGINT')
  const r0 = h.revision
  spawned[0].out.push(new TextEncoder().encode('ok\r\n'))
  await h.changed(r0, new AbortController().signal)
  const revAdvanced = h.revision > r0
  emit(cid, 1, 'agent_open_limit_and_ops', {
    title: h.info.title,
    sandboxMode: h.info.sandboxMode,
    limitCode,
    sigPg,
    wroteLs: spawned[0].writes[0] === 'ls\n',
    revAdvanced,
  })

  // Simulate user takeover via typed input, then agent write/close must refuse with user-control
  const q = makeQueue<TerminalInput>()
  const inv = { uplink: () => q.iter, uplinkWindow: undefined }
  Object.assign(ctrl, { ctx: ctx.extend({ invocation: inv }) })
  const it = ctrl.attach(agent as never, h.id, new AbortController().signal)[Symbol.asyncIterator]()
  await it.next()
  q.push({ type: 'write', sequence: 1, data: 'x', typed: true })
  await it.next()
  await it.next()
  await it.return?.()
  let writeErr = ''
  let closeErr = ''
  try { await h.write('nope') } catch (err) { writeErr = err instanceof AgentTerminalError ? err.code : '' }
  try { await h.close() } catch (err) { closeErr = err instanceof AgentTerminalError ? err.code : '' }
  await ctrl.close(agent as never, h.id)
  emit(cid, 2, 'takeover_refusal_and_history_cleanup', {
    writeErr,
    closeErr,
    hasRmHistory: rmCalls.some((c) => c.startsWith('rm -f -- /tmp/dsh-agent-history-')),
    terminated: spawned[0].getTerminated(),
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
