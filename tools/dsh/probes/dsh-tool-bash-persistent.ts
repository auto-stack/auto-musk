// Behavioral trace probe for PLAN-170 (`@deepseek-ai/dsh-tool-bash-persistent`).
import { Context } from '@deepseek-ai/cordis'
import * as Plugin from '@deepseek-ai/dsh-tool-bash-persistent'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function captureErr(fn: () => unknown): string | null {
  try {
    fn()
    return null
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

function makeFakeEnv(opts: {
  maxOutputChars?: number
  timeoutMs?: number
  initWaitReason?: string
  initExited?: boolean
  onSend?: (cmdIdx: number, text: string, submit: boolean, signal: AbortSignal) => {
    viewport?: string
    delta?: string
    truncated?: boolean
    waitReason?: string
    sessionStatus?: { kind: 'running' } | { kind: 'exited'; exitCode: number | null; signal: string | null }
    pages?: Array<{ text: string; lineEnd: number; totalLines: number; truncated: boolean }>
    throwSend?: Error
  }
}) {
  let registeredTool: {
    name: string
    description: string
    execute: (args: { command: string }, exec: { agent?: unknown; signal: AbortSignal }) => Promise<string>
    presentCall: (args: { command: string }) => { card: string; title: string }
    output: { render: (args: unknown, value: string) => Array<{ type: string; text: string }> }
  } | undefined

  const spawned: Array<{ type: string; cwd: string; id: string }> = []
  const killed: Array<{ id: string; reason: string }> = []
  const sent: Array<{ text: string; submit: boolean }> = []
  let pages: Array<{ text: string; lineEnd: number; totalLines: number; truncated: boolean }> = []
  let status: { kind: 'running' } | { kind: 'exited'; exitCode: number | null; signal: string | null } = { kind: 'running' }
  let cmdIdx = 0
  let curId = ''
  const disposers: Array<() => unknown> = []

  const ctx = new Context()
  ctx.provide('tools', {
    register(tool: typeof registeredTool) {
      registeredTool = tool
    },
  })
  ctx.provide('workingDirectory', {
    async ensure() {
      return '/ws'
    },
  })
  ctx.provide('terminals', {
    async spawn(_owner: unknown, req: { type: string; cwd: string }) {
      curId = `term-${spawned.length + 1}`
      spawned.push({ type: req.type, cwd: req.cwd, id: curId })
      status = { kind: 'running' }
      return { sessionId: curId }
    },
    list() {
      return curId === '' ? [] : [{ sessionId: curId, status }]
    },
    async kill(_owner: unknown, id: string, reason: string) {
      killed.push({ id, reason })
      curId = ''
    },
    read(_owner: unknown, _id: string, req: { offset: number; count: number }) {
      const idx = req.offset === 0 ? 0 : 1
      return pages[idx] ?? { text: '', lineEnd: 0, totalLines: 0, truncated: false }
    },
    startSend(_owner: unknown, _id: string, req: { text: string; submit: boolean; signal: AbortSignal }) {
      sent.push({ text: req.text, submit: req.submit })
      // Recognize bash init handshake
      if (req.text === 'stty -echo; set +H') {
        if (opts.initExited) {
          status = { kind: 'exited', exitCode: 1, signal: null }
        }
        return {
          done: Promise.resolve({
            viewport: '',
            truncated: false,
            waitReason: opts.initWaitReason ?? 'prompt',
            sessionStatus: status,
          }),
          readOutput: () => ({ delta: '', truncated: false }),
        }
      }
      const idx = cmdIdx++
      const spec = opts.onSend ? opts.onSend(idx, req.text, req.submit, req.signal) : {}
      if (spec.throwSend !== undefined) throw spec.throwSend
      if (spec.pages !== undefined) pages = spec.pages
      if (spec.sessionStatus !== undefined) status = spec.sessionStatus
      const res = {
        viewport: spec.viewport ?? '',
        truncated: spec.truncated ?? false,
        waitReason: spec.waitReason ?? 'prompt',
        sessionStatus: status,
      }
      return {
        done: Promise.resolve(res),
        readOutput() {
          return { delta: spec.delta ?? '', truncated: spec.truncated ?? false }
        },
      }
    },
  })

  const baseEffect = ctx.effect.bind(ctx)
  ctx.effect = ((cb: () => unknown, label?: string) => {
    const d = cb()
    if (typeof d === 'function') disposers.push(d as () => unknown)
    return baseEffect(() => () => {}, label)
  }) as typeof ctx.effect

  Plugin.apply(ctx, {
    ...(opts.maxOutputChars !== undefined ? { maxOutputChars: opts.maxOutputChars } : {}),
    ...(opts.timeoutMs !== undefined ? { timeoutMs: opts.timeoutMs } : {}),
  })

  const owner = {
    ctx: {
      effect(cb: () => unknown) {
        cb()
      },
    },
  }
  return {
    tool: registeredTool!,
    owner,
    spawned,
    killed,
    sent,
    async disposeAll() {
      for (const d of disposers) await d()
    },
  }
}

function extractMarkers(wrapped: string): { start: string; end: string } {
  const s = wrapped.indexOf('__DSH_PERSISTENT_BASH_START_')
  const sEnd = wrapped.indexOf("'", s)
  const e = wrapped.indexOf('__DSH_PERSISTENT_BASH_END_')
  const eEnd = wrapped.indexOf("'", e)
  return { start: wrapped.slice(s, sEnd), end: wrapped.slice(e, eEnd) }
}

async function case1(): Promise<void> {
  const cid = 'case_1_config_validation_and_contract'
  const ctx = new Context()
  ctx.provide('tools', { register() {} })
  ctx.provide('workingDirectory', { async ensure() { return '/ws' } })
  ctx.provide('terminals', { list: () => [] })

  const badBackend = captureErr(() => Plugin.apply(ctx, { backendType: '   ' }))
  const badTimeout = captureErr(() => Plugin.apply(ctx, { timeoutMs: 1.5 }))
  const badMaxOut = captureErr(() => Plugin.apply(ctx, { maxOutputChars: 0 }))
  const badDesc = captureErr(() => Plugin.apply(ctx, { description: '  ' }))

  const env = makeFakeEnv({})
  const sig = new AbortController().signal
  let emptyArgsErr: string | null = null
  try {
    await env.tool.execute({ command: '   ' }, { agent: env.owner, signal: sig })
  } catch (err) {
    emptyArgsErr = err instanceof Error ? err.name : String(err)
  }
  let noOwnerErr: string | null = null
  try {
    await env.tool.execute({ command: 'echo 1' }, { signal: sig })
  } catch (err) {
    noOwnerErr = err instanceof Error ? err.name : String(err)
  }

  emit(cid, 1, 'metadata_and_config_errors', {
    name: Plugin.name,
    inject: Plugin.inject,
    toolName: env.tool.name,
    present: env.tool.presentCall({ command: 'ls' }),
    rendered: env.tool.output.render({}, 'hi'),
    badBackend: badBackend !== null && badBackend.includes('backendType must be non-empty'),
    badTimeout: badTimeout !== null && badTimeout.includes('timeoutMs must be a positive safe integer'),
    badMaxOut: badMaxOut !== null && badMaxOut.includes('maxOutputChars must be a positive safe integer'),
    badDesc: badDesc !== null && badDesc.includes('description must be non-empty'),
  })
  emit(cid, 2, 'tool_arg_and_owner_errors', {
    emptyArgsErr,
    noOwnerErr,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_init_quoting_trim_and_stdin'
  const env = makeFakeEnv({
    maxOutputChars: 12,
    onSend(idx, text) {
      const m = extractMarkers(text)
      if (idx === 0) {
        // Exit code 0 STILL emits [Command finished with exit code 0], and multiple trailing newlines are stripped
        return {
          pages: [
            { text: `${m.start}\nline-ok\n\n\r\n${m.end}0\r\n`, lineEnd: 4, totalLines: 4, truncated: false },
          ],
        }
      }
      if (idx === 1) {
        // Multi-page scrollback + non-zero exit code + emoji truncation
        return {
          pages: [
            { text: `after\n${m.end}7\n`, lineEnd: 1, totalLines: 2, truncated: false },
            { text: `${m.start}\nhello😀world!\n`, lineEnd: 2, totalLines: 2, truncated: false },
          ],
        }
      }
      // stdin_read early return
      return {
        waitReason: 'stdin_read',
        delta: 'partial-out\n\n',
        pages: [{ text: '$ ', lineEnd: 1, totalLines: 1, truncated: false }],
      }
    },
  })
  const sig = new AbortController().signal
  const out0 = await env.tool.execute({ command: "echo 'a\\b'\nc" }, { agent: env.owner, signal: sig })
  const out1 = await env.tool.execute({ command: 'fail' }, { agent: env.owner, signal: sig })
  const out2 = await env.tool.execute({ command: 'read' }, { agent: env.owner, signal: sig })

  const initSent = env.sent[0]!.text
  const hasEscaped = env.sent[1]!.text.includes("\\'") && env.sent[1]!.text.includes('\\\\') && env.sent[1]!.text.includes('\\n')

  emit(cid, 1, 'init_and_quoting', {
    spawnCount: env.spawned.length,
    initSent,
    hasEscaped,
    out0,
    out1,
  })
  emit(cid, 2, 'stdin_read_partial', {
    out2,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_init_rejected_exit_and_dispose'
  const envInitFail = makeFakeEnv({ initWaitReason: 'timeout' })
  let initErrCode: string | null = null
  try {
    await envInitFail.tool.execute({ command: 'echo x' }, { agent: envInitFail.owner, signal: new AbortController().signal })
  } catch (err) {
    initErrCode = (err as { code?: string }).code ?? null
  }

  const env = makeFakeEnv({
    onSend(idx, text) {
      const m = extractMarkers(text)
      if (idx === 0) {
        return {
          sessionStatus: { kind: 'exited', exitCode: 42, signal: null },
          pages: [{ text: `${m.start}\nbye\n`, lineEnd: 2, totalLines: 2, truncated: false }],
        }
      }
      return {
        pages: [{ text: `${m.start}\nalive\n${m.end}0\n`, lineEnd: 3, totalLines: 3, truncated: false }],
      }
    },
  })
  const sig = new AbortController().signal
  const exitOut = await env.tool.execute({ command: 'exit 42' }, { agent: env.owner, signal: sig })
  const afterReset = await env.tool.execute({ command: 'echo back' }, { agent: env.owner, signal: sig })
  await env.disposeAll()

  emit(cid, 1, 'init_rejected_and_exit_recovery', {
    initErrCode,
    initFailKilled: envInitFail.killed.length,
    exitOut,
    afterReset,
    spawnCount: env.spawned.length,
    killedCount: env.killed.length,
  })

  const envAb = makeFakeEnv({})
  const ac = new AbortController()
  ac.abort(new Error('cancelled'))
  const abOut = await envAb.tool.execute({ command: 'never' }, { agent: envAb.owner, signal: ac.signal })

  const envThrow = makeFakeEnv({
    onSend() {
      return { throwSend: new Error('pipe broken') }
    },
  })
  let sendErrMsg: string | null = null
  try {
    await envThrow.tool.execute({ command: 'boom' }, { agent: envThrow.owner, signal: new AbortController().signal })
  } catch (err) {
    sendErrMsg = err instanceof Error ? err.message : String(err)
  }

  emit(cid, 2, 'abort_and_send_error_reset', {
    abOut,
    abSpawnCount: envAb.spawned.length,
    sendErrMsg,
    throwKilledCount: envThrow.killed.length,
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
