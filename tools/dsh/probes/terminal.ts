import { Context } from '@deepseek-ai/cordis'
import AgentRegistry from '@deepseek-ai/dsh-agent'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { HarnessError } from '@deepseek-ai/dsh-error'
import { Session, SessionId } from '@deepseek-ai/dsh-session'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import TerminalSessionService, {
  TerminalBackendCleanupError,
  TerminalError,
  TerminalSessionId,
} from '@deepseek-ai/dsh-terminal'
import type {
  TerminalBackend,
  TerminalBackendSession,
  TerminalSendOperation,
  TerminalSessionStatus,
} from '@deepseek-ai/dsh-terminal'
import { unsupportedInbox, unsupportedModel } from '@deepseek-ai/dsh-agent-loop-testkit'

function emit(case_id: string, step: number, op: string, payload: Record<string, unknown>): void {
  console.log('TRACE|' + JSON.stringify({ case: case_id, step, op, ...payload }))
}

class StubSession implements TerminalBackendSession {
  readonly motd = 'stub ready'
  readonly pid = 123
  closed: string[] = []
  statusValue: TerminalSessionStatus = { kind: 'running' }
  operation: TerminalSendOperation | undefined
  rejectClose = false

  startSend(): TerminalSendOperation {
    let settle!: () => void
    const done = new Promise<void>((resolve) => { settle = resolve }).then(() => ({
      viewport: 'done',
      waitReason: 'stdin_read' as const,
      sessionStatus: this.statusValue,
      truncated: false,
    }))
    const op: TerminalSendOperation = {
      done,
      readOutput: () => ({ delta: 'delta', truncated: false }),
      cancel: () => { settle(); return true },
    }
    this.operation = op
    return op
  }

  read(request: { offset?: number; count?: number }) {
    return { text: `${request.offset ?? 0}:${request.count ?? 0}`, totalLines: 1, lineBegin: 0, lineEnd: 1, truncated: false }
  }

  async signal(sig: string) {
    return { delivered: true as const, targetPgid: sig === 'SIGINT' ? 12 : 13 }
  }

  status(): TerminalSessionStatus {
    return this.statusValue
  }

  async close(reason: string): Promise<void> {
    this.closed.push(reason)
    if (this.rejectClose) throw new Error('close failed')
    this.statusValue = { kind: 'exited', exitCode: 0, signal: null }
    this.operation?.cancel()
  }
}

function makeBackend(type = 'stub') {
  const sessions: StubSession[] = []
  const provider: TerminalBackend = {
    type,
    async spawn() {
      const s = new StubSession()
      sessions.push(s)
      return s
    },
  }
  return { provider, sessions }
}

function makeStubAgent(ctx: Context, rawId: string): { agent: Agent; dispose: () => Promise<void> } {
  const id = SessionId(rawId)
  const scopeFiber = ctx.plugin(() => {})
  const session = Session.create(id)
  const agent: Agent = {
    id,
    options: {},
    session,
    model: unsupportedModel(),
    inbox: unsupportedInbox(),
    status: 'idle',
    ctx: scopeFiber.ctx,
    send: () => {},
    followup: () => {},
    steer: () => ({ outcome: Promise.resolve({ status: 'rejected' as const }) }),
    inject: () => {},
    cancel() {},
    runMaintenance: (task) => task(new AbortController().signal),
    whenIdle: () => Promise.resolve(),
  }
  return { agent, dispose: async () => { await scopeFiber.dispose() } }
}

async function makeHarness() {
  const ctx = new Context()
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(AgentRegistry)
  const fiber = await ctx.plugin(TerminalSessionService)
  return { ctx, dispose: async () => { await fiber.dispose() } }
}

function case1(): void {
  const id = 'case_1_v01_errors_and_session_id_brand'
  const tid = TerminalSessionId('pty-1')
  const err = new TerminalError('bad', 'NO_BACKEND')
  const cleanup = new TerminalBackendCleanupError(new Error('spawn boom'), new Error('clean boom'))
  emit(id, 1, 'terminal_error', {
    tid,
    name: err.name,
    code: err.code,
    isTerminal: err instanceof TerminalError,
    isHarness: err instanceof HarnessError,
  })
  emit(id, 2, 'cleanup_error', {
    name: cleanup.name,
    code: cleanup.code,
    errCount: cleanup.errors.length,
    causeIsAgg: cleanup.cause instanceof AggregateError,
    msg: cleanup.message,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_backend_registry_and_dispose'
  const h = await makeHarness()
  const b = makeBackend('stub')
  const d1 = h.ctx.terminals.registerBackend(b.provider)
  let dupCode = ''
  try {
    h.ctx.terminals.registerBackend(b.provider)
  } catch (e: any) {
    dupCode = e?.code ?? ''
  }
  const before = h.ctx.terminals.listBackends()
  let emptyThrew = false
  try {
    h.ctx.terminals.registerBackend(makeBackend('').provider)
  } catch {
    emptyThrew = true
  }
  emit(id, 1, 'registered', { before, dupCode, emptyThrew })
  d1()
  const after = h.ctx.terminals.listBackends()
  emit(id, 2, 'disposed', { after })
  await h.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_spawn_fence_and_send_lock'
  const h = await makeHarness()
  const b = makeBackend('stub')
  h.ctx.terminals.registerBackend(b.provider)
  const a1 = makeStubAgent(h.ctx, 'owner-1')
  const a2 = makeStubAgent(h.ctx, 'owner-2')
  await h.ctx.agents.register(a1.agent)
  await h.ctx.agents.register(a2.agent)
  const spawned = await h.ctx.terminals.spawn(a1.agent, { type: 'stub', name: 'main' })
  let foreignCode = ''
  try {
    h.ctx.terminals.read(a2.agent, spawned.sessionId, { offset: 1, count: 2 })
  } catch (e: any) {
    foreignCode = e?.code ?? ''
  }
  const readRes = h.ctx.terminals.read(a1.agent, spawned.sessionId, { offset: 1, count: 2 })
  const op = h.ctx.terminals.startSend(a1.agent, spawned.sessionId, { text: 'hi', submit: true })
  let activeCode = ''
  try {
    h.ctx.terminals.startSend(a1.agent, spawned.sessionId, { text: 'dup', submit: true })
  } catch (e: any) {
    activeCode = e?.code ?? ''
  }
  op.cancel()
  await op.done
  const k1 = await h.ctx.terminals.kill(a1.agent, spawned.sessionId, 'done')
  emit(id, 1, 'spawn_and_fence', {
    sessionId: spawned.sessionId,
    name: spawned.name,
    pid: spawned.pid,
    motd: spawned.motd,
    readText: readRes.text,
    foreignCode,
  })
  emit(id, 2, 'send_and_kill', {
    activeCode,
    killed: k1,
    hasActivityAfter: h.ctx.terminals.hasOwnerActivity(a1.agent),
    closeReason: b.sessions[0]!.closed[0],
  })
  await a1.dispose()
  await a2.dispose()
  await h.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_close_retry_and_dispose_cleanup'
  const h = await makeHarness()
  const b = makeBackend('stub')
  h.ctx.terminals.registerBackend(b.provider)
  const a1 = makeStubAgent(h.ctx, 'owner')
  await h.ctx.agents.register(a1.agent)
  const sp = await h.ctx.terminals.spawn(a1.agent, { type: 'stub' })
  b.sessions[0]!.rejectClose = true
  let firstKillThrew = false
  try {
    await h.ctx.terminals.kill(a1.agent, sp.sessionId, 'fail-1')
  } catch {
    firstKillThrew = true
  }
  b.sessions[0]!.rejectClose = false
  const retryKilled = await h.ctx.terminals.kill(a1.agent, sp.sessionId, 'retry-2')
  emit(id, 1, 'kill_retry', {
    firstKillThrew,
    retryKilled,
    closed: b.sessions[0]!.closed,
  })
  const service = h.ctx.terminals
  await h.dispose()
  let disposingCode = ''
  try {
    await service.spawn(a1.agent, { type: 'stub' })
  } catch (e: any) {
    disposingCode = e?.code ?? ''
  }
  emit(id, 2, 'after_dispose', { disposingCode })
  await a1.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
