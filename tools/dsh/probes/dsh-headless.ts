import { Context } from './rc/vendor/cordis/src/index.ts'
import { provideCmdline } from './rc/packages/boot/cmdline/src/index.ts'
import { SessionQueryError } from './rc/packages/session-query/session-query/src/index.ts'
import { apply as applyRunner, Config as RunnerConfig } from './rc/packages/bundle/headless/src/index.ts'
import { boundJsonLine, projectJsonRun } from './rc/packages/bundle/headless/src/json-stream.ts'
import { internals as runnerInternals } from './rc/packages/bundle/headless/src/runner-internals.ts'
import { apply as applyStartup, HEADLESS_STARTUP_SERVICE } from './rc/packages/bundle/headless/src/startup.ts'
import { internals as startupInternals } from './rc/packages/bundle/headless/src/startup-internals.ts'

function emitTrace(caseName: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseName, step, op, ...payload })}`)
}

function emitCasePass(caseName: string): void {
  console.log(`CASE_PASS|${caseName}`)
}

async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 40; i++) {
    await Promise.resolve()
  }
}

function makeFakeSession(id: string, header: Record<string, unknown>, initialEvents: Array<Record<string, unknown>> = []) {
  const events: Array<Record<string, unknown>> = initialEvents.map((e, i) => ({ seq: i, ...e }))
  return {
    id,
    header,
    get seq() {
      return events.length
    },
    eventAt(seq: number) {
      return events[seq]
    },
    pushEvent(ev: Record<string, unknown>) {
      const rec = { seq: events.length, ...ev }
      events.push(rec)
      return rec
    },
  }
}

// Case 1: json-stream projection and byte/depth bounds
async function case1JsonStream(): Promise<void> {
  const caseName = 'case_1_json_stream_projection_and_bounds'
  const lines: string[] = []
  const sink = { write(chunk: string) { lines.push(chunk); return true } }
  const ctx = new Context()
  const sess = makeFakeSession('sess-1', { cwd: '/repo' })
  const otherSess = makeFakeSession('sess-other', { cwd: '/repo' })
  const agent = { id: 'sess-1', session: sess } as any

  const proj = projectJsonRun(ctx, agent, sink, { cwd: '/repo', maxStringBytes: 12 })
  ctx.emit('session/event', otherSess as any, { type: 'turn/start', data: { turn: 99 } } as any)
  ctx.emit('session/event', sess as any, { type: 'turn/start', data: { turn: 1 } } as any)
  ctx.emit('session/event', sess as any, { type: 'step/start', data: { turn: 1, step: 1 } } as any)
  // Retried attempt with usage: content must not be emitted, usage accumulates.
  ctx.emit('session/event', sess as any, {
    type: 'assistant/attempt',
    data: {
      stream: [
        { type: 'chunk', chunk: { type: 'text-delta', text: 'discarded' } },
        { type: 'chunk', chunk: { type: 'usage', usage: { inputTokens: 10, outputTokens: 2, totalTokens: 12, cacheReadTokens: 4 } } },
      ],
    },
  } as any)
  ctx.emit('session/event', sess as any, {
    type: 'assistant/message',
    data: {
      message: {
        content: [
          { type: 'reasoning', text: 'think' },
          { type: 'text', text: 'hi' },
        ],
      },
      usage: { inputTokens: 5, outputTokens: 3, totalTokens: 8 },
    },
  } as any)
  ctx.emit('session/event', sess as any, {
    type: 'step/end',
    data: { turn: 1, step: 1 },
  } as any)
  // Step 2: attempt omits usage -> step_end omits usage entirely.
  ctx.emit('session/event', sess as any, { type: 'step/start', data: { turn: 1, step: 2 } } as any)
  ctx.emit('session/event', sess as any, {
    type: 'assistant/attempt',
    data: { stream: [{ type: 'text-delta', text: 'no-usage' }] },
  } as any)
  ctx.emit('session/event', sess as any, {
    type: 'assistant/message',
    data: {
      message: { content: [{ type: 'text', text: 'ok' }] },
      usage: { inputTokens: 1, outputTokens: 1 },
    },
  } as any)
  ctx.emit('session/event', sess as any, { type: 'tool/call', data: { callId: 'c1', name: 't', arguments: '' } } as any)
  ctx.emit('session/event', sess as any, { type: 'tool/call', data: { callId: 'c2', name: 't', arguments: '{"a":1}' } } as any)
  ctx.emit('session/event', sess as any, { type: 'tool/call', data: { callId: 'c3', name: 't', arguments: 'not-json' } } as any)
  ctx.emit('session/event', sess as any, { type: 'tool/call', data: { callId: 'c4', name: 't', arguments: '{"n":1e400}' } } as any)
  ctx.emit('session/event', sess as any, {
    type: 'tool/result',
    surfaceOp: 'replace',
    data: { message: { toolCallId: 'c0', isError: false, content: [{ type: 'text', text: 'old' }] } },
  } as any)
  ctx.emit('session/event', sess as any, {
    type: 'tool/result',
    surfaceOp: 'append',
    data: { message: { toolCallId: 'c1', isError: false, content: [{ type: 'text', text: 'done' }] } },
  } as any)
  ctx.emit('session/event', sess as any, {
    type: 'tool/result',
    surfaceOp: 'append',
    data: {
      message: { toolCallId: 'c2', isError: true, content: [{ type: 'text', text: 'boom' }] },
      error: { code: 'E_FAIL', detail: 'bad' },
    },
  } as any)
  ctx.emit('session/event', sess as any, { type: 'step/end', data: { turn: 1, step: 2 } } as any)
  ctx.emit('session/event', sess as any, { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } } as any)
  const finalLong = 'abcdefghij'.repeat(5)
  proj.finish(finalLong, { kind: 'completed' })
  proj.dispose()
  proj.finish('after-dispose', { kind: 'completed' })

  const parsedLines = lines.map(l => JSON.parse(l.trim()))
  emitTrace(caseName, 1, 'stream_events', { count: parsedLines.length, lines: parsedLines })

  // UTF-8 truncation (3-byte CJK chars), __proto__ preservation, depth 64 cut
  const utf8Res = JSON.parse(boundJsonLine({ type: 'text', text: '你好世界abc' }, 7, 1024))
  const protoObj = Object.create(null) as Record<string, unknown>
  protoObj.type = 'tool_call'
  protoObj.__proto__ = { safe: true }
  const protoLine = boundJsonLine(protoObj, 64, 1024)
  let deep: unknown = 'leaf'
  for (let i = 0; i < 66; i++) deep = { nested: deep }
  const deepRes = JSON.parse(boundJsonLine({ type: 'tool_call', input: deep }, 64, 4096))
  let cur: any = deepRes.input
  let depthCount = 0
  while (cur && typeof cur === 'object' && 'nested' in cur) {
    depthCount++
    cur = cur.nested
  }
  emitTrace(caseName, 2, 'bounds_utf8_proto_depth', {
    utf8Text: utf8Res.text,
    utf8Trunc: utf8Res.truncated === true,
    protoHasOwn: protoLine.includes('"__proto__":{"safe":true}'),
    depthCount,
    depthLeaf: cur,
    depthTrunc: deepRes.truncated === true,
  })

  // Whole-line cap: scalar fallback and type-only fallback
  const scalarFallback = JSON.parse(boundJsonLine({ type: 'tool_call', callId: 'c1', input: { a: '12345678901234567890' } }, 100, 56))
  const typeOnlyFallback = JSON.parse(boundJsonLine({ type: 'error', message: 'x'.repeat(200) }, 500, 40))
  emitTrace(caseName, 3, 'whole_line_fallback', { scalarFallback, typeOnlyFallback })

  emitCasePass(caseName)
}

// Case 2: startup CLI parsing and --json error contract
async function case2Startup(): Promise<void> {
  const caseName = 'case_2_startup_cli_parsing_and_json_errors'
  const origTty = startupInternals.stdinIsTty
  const origOut = startupInternals.stdout
  try {
    const runStartup = (argv: string[], isTty: boolean) => {
      const outBuf: string[] = []
      let exitCode: number | undefined
      startupInternals.stdinIsTty = () => isTty
      startupInternals.stdout = { write(c: string) { outBuf.push(c); return true } }
      const ctx = new Context()
      provideCmdline(ctx, {
        args: argv,
        exit(code: number) { exitCode = code },
        ready() {},
        stdin: { on() { return () => {} }, isTTY: isTty },
      } as any)
      applyStartup(ctx)
      const svc = ctx.get(HEADLESS_STARTUP_SERVICE)
      return { exitCode, out: outBuf.join(''), svc }
    }

    const r1 = runStartup(['--json', '--session-id', '  s-1  ', '--permission-mode', ' workspace-write ', '--approval-policy', 'never', '--add-dir', '/a', '--add-dir', '/a', '--add-dir', '/b', 'run', 'tests'], true)
    const r2 = runStartup([], false)
    const r3 = runStartup(['-'], true)
    const r4 = runStartup([], true)
    const r5 = runStartup(['--', '--json', 'word'], true)
    const r6 = runStartup(['--json', '--unknown-flag'], true)
    const r7 = runStartup(['--json', '--session-id', '   '], true)
    const r8 = runStartup(['--add-dir', 'rel/path'], true)
    const r9 = runStartup(['--session-id', '--json', 'hi'], true)
    const r10 = runStartup(['--help'], true)
    const r11 = runStartup(['-', 'extra'], true)
    const r12 = runStartup(['--json', '--approval-policy', 'bogus', 'hi'], true)
    const r13 = runStartup(['--', '--json', '-'], true)

    emitTrace(caseName, 1, 'valid_and_stdin', {
      r1Svc: r1.svc ?? null,
      r1Exit: r1.exitCode ?? null,
      r2TaskUndef: r2.svc?.task === undefined,
      r2HasSvc: r2.svc !== undefined,
      r3Task: r3.svc?.task ?? null,
      r5Task: r5.svc?.task ?? null,
      r5Json: r5.svc?.json ?? null,
      r9Sid: r9.svc?.sessionId ?? null,
      r9Json: r9.svc?.json ?? null,
    })

    emitTrace(caseName, 2, 'errors_and_help', {
      r4Exit: r4.exitCode ?? null,
      r4HasSvc: r4.svc !== undefined,
      r6Exit: r6.exitCode ?? null,
      r6Out: r6.out,
      r7Exit: r7.exitCode ?? null,
      r7Out: r7.out,
      r8Exit: r8.exitCode ?? null,
      r8HasSvc: r8.svc !== undefined,
      r10Exit: r10.exitCode ?? null,
      r10HasUsage: r10.out.includes('Usage: dsh --profile headless'),
      r10HasExamples: r10.out.includes('Examples:'),
      r11Exit: r11.exitCode ?? null,
      r12Exit: r12.exitCode ?? null,
      r12Out: r12.out,
      r13Exit: r13.exitCode ?? null,
      r13Out: r13.out,
    })
  } finally {
    startupInternals.stdinIsTty = origTty
    startupInternals.stdout = origOut
  }
  emitCasePass(caseName)
}

// Case 3: runner lifecycle, reasoning stream, flush order, and error recovery
async function case3RunnerLifecycle(): Promise<void> {
  const caseName = 'case_3_runner_lifecycle_reasoning_and_errors'
  const origOut = runnerInternals.stdout
  const origErr = runnerInternals.stderr
  const origRead = runnerInternals.readStdin
  try {
    const runScenario = async (opts: {
      json: boolean
      task?: string
      stdin?: string
      drive: (ctx: Context, agent: any, order: string[]) => Promise<void>
    }) => {
      const outBuf: string[] = []
      const errBuf: string[] = []
      const order: string[] = []
      let exitCode: number | undefined
      runnerInternals.stdout = { write(c: string) { outBuf.push(c); return true } }
      runnerInternals.stderr = { write(c: string) { errBuf.push(c); return true } }
      runnerInternals.readStdin = async () => opts.stdin ?? ''

      const ctx = new Context()
      let createdAgent: any = null
      ctx.provide('appExit', (code: number) => {
        order.push(`exit:${code}`)
        exitCode = code
      })
      ctx.provide('agentDefaultModel', {
        currentSelection: () => ({ provider: 'deepseek', model: 'deepseek-chat' }),
      } as any)
      ctx.provide('sessions', {
        flush: async () => { order.push('flush') },
      } as any)
      ctx.provide('fs', {
        resolve: async () => '/resolved',
        processPath: (p: string) => p,
      } as any)
      ctx.provide('agents', {
        get: () => undefined,
        create: async (co: any) => {
          const sess = makeFakeSession(co.sessionId, { cwd: co.meta.cwd })
          const agent: any = {
            id: co.sessionId,
            session: sess,
            status: 'idle',
            model: { current: () => undefined, select: () => {} },
            followup: () => {
              order.push('followup')
              void opts.drive(ctx, agent, order)
            },
            whenIdle: async () => {},
          }
          createdAgent = agent
          return { agent }
        },
        resume: async () => { throw new Error('unexpected resume') },
      } as any)
      applyRunner(ctx, { json: opts.json, ...(opts.task === undefined ? {} : { task: opts.task }) })
      await flushMicrotasks()
      return { exitCode, out: outBuf.join(''), err: errBuf.join(''), order, createdAgent }
    }

    // 3a: Text mode with unterminated reasoning stream + flush before exit
    const rText = await runScenario({
      json: false,
      task: 'hello',
      drive: async (ctx, agent) => {
        const other = { id: 'other', session: makeFakeSession('other', {}) }
        ctx.emit('agent/assistant-stream', { agent: other, frame: { type: 'chunk', chunk: { type: 'reasoning-delta', text: 'WRONG' } } } as any)
        ctx.emit('agent/assistant-stream', { agent, frame: { type: 'start' } } as any)
        ctx.emit('agent/assistant-stream', { agent, frame: { type: 'chunk', chunk: { type: 'reasoning-delta', text: 'step1' } } } as any)
        ctx.emit('agent/assistant-stream', { agent, frame: { type: 'chunk', chunk: { type: 'usage', usage: { inputTokens: 1, outputTokens: 1 } } } } as any)
        ctx.emit('agent/assistant-stream', { agent, frame: { type: 'chunk', chunk: { type: 'text-delta', text: 'ans' } } } as any)
        const s = agent.session
        s.pushEvent({ type: 'turn/start', data: { turn: 1 } })
        s.pushEvent({ type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'Final Answer' }] } } })
        s.pushEvent({ type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } })
      },
    })

    // 3b: Error turn reason -> exit 1 + stderr diagnostic
    const rErrTurn = await runScenario({
      json: false,
      stdin: 'from-stdin',
      drive: async (_ctx, agent) => {
        const s = agent.session
        s.pushEvent({ type: 'turn/start', data: { turn: 1 } })
        s.pushEvent({ type: 'turn/end', data: { turn: 1, reason: { kind: 'error', error: { code: 'RATE_LIMIT', message: 'slow down' } } } })
      },
    })

    // 3c: agent/error recovered by later turn/end vs unrecovered agent/error
    const rRecovered = await runScenario({
      json: false,
      task: 'recover',
      drive: async (ctx, agent) => {
        const s = agent.session
        s.pushEvent({ type: 'turn/start', data: { turn: 1 } })
        ctx.emit('agent/error', { agent, error: new Error('transient') } as any)
        s.pushEvent({ type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'recovered!' }] } } })
        const endEv = s.pushEvent({ type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } })
        ctx.emit('session/event', s as any, endEv as any)
      },
    })

    const rFatal = await runScenario({
      json: true,
      task: 'boom',
      drive: async (ctx, agent) => {
        const other = { id: 'other', session: makeFakeSession('other', {}) }
        ctx.emit('agent/error', { agent: other, error: new Error('ignore-me') } as any)
        ctx.emit('agent/error', { agent, error: new Error('fatal-agent-err') } as any)
      },
    })

    emitTrace(caseName, 1, 'text_mode_and_flush_order', {
      exitCode: rText.exitCode ?? null,
      out: rText.out,
      err: rText.err,
      order: rText.order,
    })
    emitTrace(caseName, 2, 'error_turn_and_stdin', {
      exitCode: rErrTurn.exitCode ?? null,
      out: rErrTurn.out,
      err: rErrTurn.err,
    })
    emitTrace(caseName, 3, 'error_recovery_and_fatal', {
      recoveredExit: rRecovered.exitCode ?? null,
      recoveredOut: rRecovered.out,
      fatalExit: rFatal.exitCode ?? null,
      fatalErr: rFatal.err,
      fatalHasJsonErr: rFatal.out.includes('"type":"error","message":"fatal-agent-err"'),
    })
  } finally {
    runnerInternals.stdout = origOut
    runnerInternals.stderr = origErr
    runnerInternals.readStdin = origRead
  }
  emitCasePass(caseName)
}

// Case 4: session adoption, guards, reasoningEffort inheritance, subagent wait loop
async function case4AdoptionAndGuards(): Promise<void> {
  const caseName = 'case_4_runner_session_adoption_and_guards'
  const origOut = runnerInternals.stdout
  const origErr = runnerInternals.stderr
  try {
    const runAdopt = async (opts: {
      config: Record<string, unknown>
      startup?: Record<string, unknown>
      hasPersistence?: boolean
      hasQuery?: boolean
      queryThrowNotFound?: boolean
      liveAgent?: any
      obsHeader?: Record<string, unknown>
      obsEvents?: Array<Record<string, unknown>>
      resumeHeader?: Record<string, unknown>
      resumeEvents?: Array<Record<string, unknown>>
      prevModel?: Record<string, unknown>
      hasPermissions?: boolean
      knownPreset?: boolean
      hasApproval?: boolean
      approvalOverride?: string
      sandboxRoots?: string[]
      subagentTicks?: number
    }) => {
      const errBuf: string[] = []
      const notes: string[] = []
      let exitCode: number | undefined
      let disposed = 0
      let selectedModel: Record<string, unknown> | undefined
      runnerInternals.stdout = { write() { return true } }
      runnerInternals.stderr = { write(c: string) { errBuf.push(c); return true } }

      const ctx = new Context()
      ctx.provide('appExit', (code: number) => { exitCode = code })
      ctx.provide('agentDefaultModel', {
        currentSelection: () => ({ provider: 'deepseek', model: 'deepseek-reasoner' }),
      } as any)
      ctx.provide('sessions', { flush: async () => {} } as any)
      ctx.provide('fs', { resolve: async () => '/repo', processPath: (p: string) => p } as any)
      if (opts.startup) ctx.provide('headlessStartup', opts.startup as any)
      if (opts.hasPersistence !== false) ctx.provide('sessionPersistence', {} as any)
      if (opts.hasQuery !== false) {
        ctx.provide('sessionQuery', {
          observeSession: async () => {
            if (opts.queryThrowNotFound) throw new SessionQueryError('missing', 'SESSION_QUERY_SESSION_NOT_FOUND')
            return {
              header: opts.obsHeader ?? { cwd: '/repo' },
              events: opts.obsEvents ?? [],
              [Symbol.dispose]() { disposed++ },
            }
          },
        } as any)
      }
      if (opts.hasPermissions) {
        ctx.provide('permissionPresets', {
          resolve(name: string) {
            if (opts.knownPreset === false) throw new Error(`unknown preset ${name}`)
            return { name }
          },
          set(_s: any, name: string) { notes.push(`perm:${name}`) },
        } as any)
      }
      if (opts.hasApproval) {
        ctx.provide('approval', {
          overrideOf: () => opts.approvalOverride,
        } as any)
      }
      if (opts.sandboxRoots !== undefined) {
        ctx.provide('sandboxPolicy', { additionalWritableRoots: opts.sandboxRoots } as any)
      }
      if (opts.subagentTicks !== undefined) {
        let left = opts.subagentTicks
        ctx.provide('subagents', {
          waitForTreeWork: async () => {
            notes.push(`sub:${left}`)
            if (left > 0) { left--; return true }
            return false
          },
        } as any)
      }
      ctx.provide('agents', {
        get: () => opts.liveAgent,
        create: async (co: any) => {
          const sess = makeFakeSession(co.sessionId, { cwd: co.meta.cwd })
          const agent: any = {
            id: co.sessionId,
            session: sess,
            status: 'idle',
            model: { current: () => undefined, select: (m: any) => { selectedModel = m } },
            followup: () => {
              sess.pushEvent({ type: 'turn/start', data: { turn: 1 } })
              sess.pushEvent({ type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'ok' }] } } })
              sess.pushEvent({ type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } })
            },
            whenIdle: async () => {},
          }
          co.setup?.(new Context(), agent)
          return { agent }
        },
        resume: async (ro: any) => {
          const sess = makeFakeSession(ro.resumeSessionId, opts.resumeHeader ?? { cwd: '/repo' }, opts.resumeEvents ?? [])
          const agent: any = {
            id: ro.resumeSessionId,
            session: sess,
            status: 'idle',
            model: {
              current: () => opts.prevModel,
              select: (m: any) => { selectedModel = m },
            },
            followup: () => {
              sess.pushEvent({ type: 'turn/start', data: { turn: 1 } })
              sess.pushEvent({ type: 'assistant/message', data: { message: { content: [{ type: 'text', text: 'resumed' }] } } })
              sess.pushEvent({ type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } })
            },
            whenIdle: async () => {},
          }
          ro.setup?.(new Context(), agent)
          return { agent }
        },
      } as any)
      applyRunner(ctx, opts.config)
      await flushMicrotasks()
      return { exitCode, err: errBuf.join('').trim(), disposed, selectedModel: selectedModel ?? null, notes }
    }

    const noPersist = await runAdopt({ config: { task: 'hi', sessionId: 's-1' }, hasPersistence: false })
    const noQuery = await runAdopt({ config: { task: 'hi', sessionId: 's-1' }, hasQuery: false })
    const notFound = await runAdopt({ config: { task: 'hi', sessionId: 's-1' }, queryThrowNotFound: true })
    const wrongCwd = await runAdopt({ config: { task: 'hi', sessionId: 's-1' }, obsHeader: { cwd: '/other' } })
    const subOrigin = await runAdopt({ config: { task: 'hi', sessionId: 's-1' }, obsHeader: { cwd: '/repo', origin: 'subagent' } })
    const presetHdr = await runAdopt({ config: { task: 'hi', sessionId: 's-1' }, obsHeader: { cwd: '/repo', agentPreset: 'coder' } })
    const badPresetEv = await runAdopt({ config: { task: 'hi', sessionId: 's-1' }, obsHeader: { cwd: '/repo' }, obsEvents: [{ type: 'agent-preset/selected', data: { agentPreset: '' } }] })
    const liveRef = await runAdopt({
      config: { task: 'hi', sessionId: 's-1' },
      liveAgent: { id: 's-1', session: makeFakeSession('s-1', { cwd: '/repo' }) },
    })

    emitTrace(caseName, 1, 'adoption_refusals', {
      noPersist: noPersist.err,
      noQuery: noQuery.err,
      notFound: notFound.err,
      wrongCwd: wrongCwd.err,
      wrongCwdDisposed: wrongCwd.disposed,
      subOrigin: subOrigin.err,
      presetHdr: presetHdr.err,
      badPresetEv: badPresetEv.err,
      liveRef: liveRef.err,
    })

    const okResume = await runAdopt({
      config: { task: 'continue', sessionId: 's-ok', approvalPolicy: 'never', permissionMode: 'workspace-write' },
      prevModel: { provider: 'deepseek', model: 'deepseek-reasoner', reasoningEffort: 'high' },
      hasPermissions: true,
      hasApproval: true,
      approvalOverride: 'never',
      subagentTicks: 2,
    })
    const badDir = await runAdopt({
      config: { task: 'hi' },
      startup: { additionalWritableRoots: ['/extra'] },
      sandboxRoots: [],
    })
    const noPerm = await runAdopt({
      config: { task: 'hi', permissionMode: 'x' },
      hasPermissions: false,
    })
    const noAppr = await runAdopt({
      config: { task: 'hi', approvalPolicy: 'ask' },
      hasApproval: false,
    })
    const _cfgOk = RunnerConfig({ task: 'hi', json: true, approvalPolicy: 'ask' })
    void _cfgOk

    emitTrace(caseName, 2, 'resume_inherit_and_guards', {
      okExit: okResume.exitCode ?? null,
      okDisposed: okResume.disposed,
      inheritedEffort: (okResume.selectedModel as any)?.reasoningEffort ?? null,
      okNotes: okResume.notes,
      badDirErr: badDir.err,
      noPermErr: noPerm.err,
      noApprErr: noAppr.err,
    })
  } finally {
    runnerInternals.stdout = origOut
    runnerInternals.stderr = origErr
  }
  emitCasePass(caseName)
}

await case1JsonStream()
await case2Startup()
await case3RunnerLifecycle()
await case4AdoptionAndGuards()
console.log('ALL_SPEC_PASS|4')
