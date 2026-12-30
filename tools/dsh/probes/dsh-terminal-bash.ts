// Behavioral trace probe for PLAN-188 (`@deepseek-ai/dsh-terminal-bash` Slice 2/2, 4/4 closure).
import { EventEmitter } from 'node:events'
import { Config, PWSH_PROMPT_SETUP, BashTerminalBackend, apply, inject, name } from './rc/packages/terminal/terminal-bash/src/index.ts'
import { LocalPtySession } from './rc/packages/terminal/terminal-bash/src/session.ts'
import { resolveConfig } from './rc/packages/terminal/terminal-bash/src/config.ts'

function emit(caseId: string, step: number, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, op: caseId, step, ...fields })}`)
}

function makeTerminal(pid = 4242) {
  const output = new EventEmitter()
  let resolveDone!: (o: { exitCode: number | null; signal: string | null }) => void
  const done = new Promise<{ exitCode: number | null; signal: string | null }>((r) => { resolveDone = r })
  const writes: string[] = []
  const signals: string[] = []
  let terminateCalls = 0
  return {
    pid,
    output,
    done,
    writes,
    signals,
    get terminateCalls() { return terminateCalls },
    resolveDone,
    write: async (data: string) => { writes.push(data) },
    inspectForeground: async () => ({ processGroupId: pid, inputWaiting: true }),
    signalForeground: async (sig: string) => { signals.push(sig); return pid },
    terminate: async () => { terminateCalls += 1; resolveDone({ exitCode: 0, signal: null }) },
  }
}

function makeOwner(id = 'agent-1') {
  const listeners: Array<(...args: unknown[]) => unknown> = []
  const session = { id: 'sess-1' }
  return {
    id,
    session,
    listeners,
    ctx: {
      on: (_name: string, fn: (...args: unknown[]) => unknown) => { listeners.push(fn) },
    },
  }
}

function makeCtx(policyMode: string, hasActivity = false, sandbox?: { confine: (argv: string[], policy: unknown) => Promise<{ argv: string[] }> }) {
  const registered: Array<{ type: string }> = []
  return {
    registered,
    terminals: {
      registerBackend: (b: { type: string }) => { registered.push(b) },
      hasOwnerActivity: () => hasActivity,
    },
    sandboxPolicy: {
      defaultMode: policyMode,
      overrideOf: () => undefined,
      resolve: () => ({ mode: policyMode, workspaceRoot: '/ws', allowNetwork: false, writableRoots: ['/ws'] }),
    },
    workingDirectory: {
      ensure: async () => '/ws',
    },
    subprocess: {
      spawnTerminal: async () => makeTerminal(),
    },
    get: (key: string) => (key === 'sandbox' ? sandbox : undefined),
  }
}

async function captureAsyncErr(fn: () => Promise<unknown>): Promise<{ name: string; code: string; message: string }> {
  try {
    await fn()
    return { name: 'NONE', code: 'NONE', message: 'NO_ERROR' }
  } catch (err) {
    const e = err as { name?: string; code?: string; message?: string }
    return {
      name: String(e?.name ?? 'Error'),
      code: String(e?.code ?? ''),
      message: String(e?.message ?? err),
    }
  }
}

function captureSyncErr(fn: () => unknown): { name: string; code: string; message: string } {
  try {
    fn()
    return { name: 'NONE', code: 'NONE', message: 'NO_ERROR' }
  } catch (err) {
    const e = err as { name?: string; code?: string; message?: string }
    return {
      name: String(e?.name ?? 'Error'),
      code: String(e?.code ?? ''),
      message: String(e?.message ?? err),
    }
  }
}

async function case1PluginMetaAndBackendErrors(): Promise<void> {
  const cid = 'case_1_plugin_meta_and_backend_errors'
  const defaults = Config({})
  const ctx = makeCtx('danger-full-access')
  apply(ctx as never, defaults)
  emit(cid, 1, {
    name,
    inject,
    pwshPromptSetup: PWSH_PROMPT_SETUP,
    backendType: defaults.backendType,
    shellDialect: defaults.shellDialect,
    rows: defaults.rows,
    cols: defaults.cols,
    timeoutMs: defaults.timeoutMs,
    registeredCount: ctx.registered.length,
    registeredType: ctx.registered[0]?.type,
  })

  const cfg = resolveConfig(defaults)
  const owner = makeOwner('a1')
  const noSb = new BashTerminalBackend(makeCtx('workspace-write') as never, cfg)
  const errNoSb = await captureAsyncErr(() => noSb.spawn({ owner: owner as never, sessionId: 's1' as never }))

  const emptyArgv = new BashTerminalBackend(
    makeCtx('read-only', false, { confine: async () => ({ argv: [] }) }) as never,
    cfg,
  )
  const errEmpty = await captureAsyncErr(() => emptyArgv.spawn({ owner: owner as never, sessionId: 's2' as never }))

  const ac = new AbortController()
  const reason = new Error('caller stopped')
  ac.abort(reason)
  const errAbort = await captureAsyncErr(() => noSb.spawn({ owner: owner as never, sessionId: 's3' as never, signal: ac.signal }))
  emit(cid, 2, {
    errNoSbCode: errNoSb.code,
    errNoSbMsg: errNoSb.message,
    errEmptyCode: errEmpty.code,
    errEmptyMsg: errEmpty.message,
    errAbortMsg: errAbort.message,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2SessionReadAndTruncation(): Promise<void> {
  const cid = 'case_2_session_read_and_truncation'
  const cfg = resolveConfig(Config({}))
  const term = makeTerminal(4242)
  const sess = new LocalPtySession(term as never, cfg)
  term.output.emit('data', Buffer.from('l1\nl2\nl3\na你b', 'utf8'))
  const r0 = sess.read({ offset: 0, count: 2 })
  const r1 = sess.read({ offset: 1, count: 2 })
  const rOob = sess.read({ offset: 99, count: 5 })
  const errOff = captureSyncErr(() => sess.read({ offset: -1, count: 1 }))
  const errCnt = captureSyncErr(() => sess.read({ offset: 0, count: 0 }))
  emit(cid, 1, {
    pid: sess.pid,
    statusKind: sess.status().kind,
    r0,
    r1,
    rOob,
    errOffMsg: errOff.message,
    errCntMsg: errCnt.message,
  })

  const cfg2 = resolveConfig(Config({ scrollbackLines: 2, maxReadBytes: 4 }))
  const term2 = makeTerminal(5151)
  const sess2 = new LocalPtySession(term2 as never, cfg2)
  term2.output.emit('data', 'x1\nx2\nx3\n')
  const rLines = sess2.read({ offset: 0, count: 10 })
  term2.output.emit('data', 'a😀b')
  const rBytes = sess2.read({ offset: 0, count: 10 })
  const sigRes = await sess2.signal('SIGINT')
  term.output.emit('end')
  term2.output.emit('end')
  await sess.close('done')
  await sess2.close('done')
  emit(cid, 2, {
    rLines,
    rBytes,
    sigRes,
    term2Signals: term2.signals,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3SpawnHandshakeAndFence(): Promise<void> {
  const cid = 'case_3_spawn_handshake_and_fence'
  let capturedBashEnv: Record<string, string> | undefined
  let capturedPwshEnv: Record<string, string> | undefined
  const owner = makeOwner('owner-3')
  const ctx = makeCtx('danger-full-access', true)

  const makeFakeSess = (motd = 'ready') => ({
    motd,
    pid: 1,
    initialize: async () => {},
    startSend: () => ({
      done: Promise.resolve({ viewport: 'ok', waitReason: 'stdin_read', sessionStatus: { kind: 'running' }, truncated: false }),
      cancel: () => false,
      readOutput: () => ({ delta: '', truncated: false }),
    }),
    read: () => ({ text: '', totalLines: 0, lineBegin: 0, lineEnd: 0, truncated: false }),
    signal: async () => ({ delivered: true, targetPgid: 1 }),
    status: () => ({ kind: 'running' }),
    close: async () => {},
  })

  const bashBackend = new BashTerminalBackend(
    ctx as never,
    resolveConfig(Config({ shellDialect: 'bash' })),
    async (sp) => { capturedBashEnv = sp.env as Record<string, string>; return makeTerminal() as never },
    () => makeFakeSess() as never,
  )
  await bashBackend.spawn({ owner: owner as never, sessionId: 'pty-b' as never })

  const pwshBackend = new BashTerminalBackend(
    ctx as never,
    resolveConfig(Config({ shellDialect: 'pwsh', shellPath: '/usr/bin/pwsh', shellArgs: [] })),
    async (sp) => { capturedPwshEnv = sp.env as Record<string, string>; return makeTerminal() as never },
    () => makeFakeSess() as never,
  )
  await pwshBackend.spawn({ owner: owner as never, sessionId: 'pty-p' as never })

  const fenceErr = captureSyncErr(() => {
    owner.listeners[0]?.('emit', 'session/event', [owner.session, { type: 'sandbox/mode', data: { mode: 'read-only' } }])
  })
  const sameModeErr = captureSyncErr(() => {
    owner.listeners[0]?.('emit', 'session/event', [owner.session, { type: 'sandbox/mode', data: { mode: 'danger-full-access' } }])
  })
  emit(cid, 1, {
    bashEnvKeys: Object.keys(capturedBashEnv ?? {}).sort(),
    bashPs1: capturedBashEnv?.PS1,
    pwshEnvKeys: Object.keys(capturedPwshEnv ?? {}).sort(),
    pwshNoColor: capturedPwshEnv?.NO_COLOR,
    fenceMsg: fenceErr.message,
    sameModeMsg: sameModeErr.message,
    listenerCount: owner.listeners.length,
  })

  const failTerm = makeTerminal(6161)
  const failSess = new LocalPtySession(failTerm as never, resolveConfig(Config({})))
  failTerm.terminate = async () => { throw new Error('kill failed') }
  const cleanupBackend = new BashTerminalBackend(
    makeCtx('danger-full-access', false) as never,
    resolveConfig(Config({ shellDialect: 'bash' })),
    async () => failTerm as never,
    () => ({
      ...failSess,
      initialize: async () => {
        const e = new Error('PTY shell exited during startup') as Error & { code?: string }
        e.name = 'TerminalError'
        e.code = 'STARTUP_EXITED'
        throw e
      },
      close: (reason: string) => failSess.close(reason),
    }) as never,
  )
  const cleanupErr = await captureAsyncErr(() => cleanupBackend.spawn({ owner: makeOwner('owner-c') as never, sessionId: 'pty-c' as never }))
  const sendClosedErr = captureSyncErr(() => failSess.startSend({ text: 'ls', submit: true }))
  const sigClosedErr = await captureAsyncErr(() => failSess.signal('SIGINT'))
  emit(cid, 2, {
    cleanupCode: cleanupErr.code,
    cleanupMsg: cleanupErr.message,
    sendClosedCode: sendClosedErr.code,
    sendClosedMsg: sendClosedErr.message,
    sigClosedCode: sigClosedErr.code,
    sigClosedMsg: sigClosedErr.message,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function main(): Promise<void> {
  await case1PluginMetaAndBackendErrors()
  await case2SessionReadAndTruncation()
  await case3SpawnHandshakeAndFence()
  console.log('ALL_SPEC_PASS|3')
}

void main()
