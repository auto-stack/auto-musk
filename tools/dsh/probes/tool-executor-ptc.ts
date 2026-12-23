import { Context } from '@deepseek-ai/cordis'
import Sessions, { SessionId } from '@deepseek-ai/dsh-session'
import SessionProjections from '@deepseek-ai/dsh-session-projection'
import SandboxPolicy, { setSandboxMode } from '@deepseek-ai/dsh-sandbox-policy'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolsService, { defineTool } from '@deepseek-ai/dsh-tools'
import { ToolCallId } from '@deepseek-ai/dsh-llm'
import { PtcCalls } from './rc/packages/core/tool-executor-ptc/src/ptc-calls.ts'
import { CodeResetFailedError, CodeRunFailedError } from './rc/packages/core/tool-executor-ptc/src/errors.ts'
import { PtcExecutor, apply, inject, name } from './rc/packages/core/tool-executor-ptc/src/index.ts'
import { createRunCodeTool, requirePtcRuntime } from './rc/packages/core/tool-executor-ptc/src/ptc.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function case1(): Promise<void> {
  const id = 'case_1_v01_ptc_calls_lifecycle'
  const ctx = new Context()
  await ctx.plugin(Sessions)
  await ctx.plugin(SessionProjections)
  await ctx.plugin(SandboxPolicy, { mode: 'workspace-write' })
  const session = ctx.sessions.create(SessionId('ptc-calls'))
  const other = ctx.sessions.create(SessionId('another'))
  const calls = new PtcCalls(ctx)
  const mode = () => ctx.sandboxPolicy.resolve({ session }).mode
  const signal = new AbortController().signal

  const cleanup = Promise.withResolvers<undefined>()
  let oldSignal: AbortSignal | undefined
  let nextStarted = false
  const first = calls.run(session.id, signal, mode, async (current) => {
    oldSignal = current
    await cleanup.promise
  })
  session.append('turn/start', { turn: 1 })
  setSandboxMode(other, 'read-only')
  const otherOk = oldSignal?.aborted === false
  setSandboxMode(session, 'workspace-write')
  const sameOk = oldSignal?.aborted === false
  setSandboxMode(session, 'read-only')
  const changedAborted = oldSignal?.aborted === true
  const second = calls.run(session.id, signal, mode, async () => {
    nextStarted = true
    return mode()
  })
  const waitedForCleanup = !nextStarted
  setSandboxMode(session, 'danger-full-access')
  cleanup.resolve(undefined)
  await first
  const secondMode = await second
  emit(id, 1, 'mode_change_and_cleanup', {
    other_ok: otherOk,
    same_ok: sameOk,
    changed_aborted: changedAborted,
    waited_for_cleanup: waitedForCleanup,
    second_mode: secondMode,
  })

  let resetFailed = false
  try {
    await calls.reset(session.id, async () => { throw new Error('release failed') })
  } catch (err) {
    resetFailed = err instanceof Error && err.message.includes('release failed')
  }
  let blockedIsCodeRunFailed = false
  let blockedHasHint = false
  let blockedBodyRan = false
  try {
    await calls.run(session.id, signal, mode, async () => {
      blockedBodyRan = true
      return 'bad'
    })
  } catch (err) {
    blockedIsCodeRunFailed = err instanceof CodeRunFailedError
    blockedHasHint = err instanceof Error && err.message.includes('Ask the host to reset it before running more code')
  }
  let notified = false
  await calls.reset(session.id, async () => {}, () => { notified = true })
  const recovered = await calls.run(session.id, signal, mode, async () => 'fresh')

  await ctx.fiber.dispose()
  let disposedRunErr = false
  let disposedResetErr = false
  try {
    await calls.run(session.id, signal, mode, async () => 'x')
  } catch (err) {
    disposedRunErr = err instanceof Error && err.message.includes('PTC tool executor disposed')
  }
  try {
    await calls.reset(session.id, async () => {})
  } catch (err) {
    disposedResetErr = err instanceof Error && err.message.includes('PTC tool executor disposed')
  }
  emit(id, 2, 'reset_failure_recovery_and_dispose', {
    reset_failed: resetFailed,
    blocked_is_code_run_failed: blockedIsCodeRunFailed,
    blocked_has_hint: blockedHasHint,
    blocked_body_ran: blockedBodyRan,
    notified,
    recovered,
    disposed_run_err: disposedRunErr,
    disposed_reset_err: disposedResetErr,
  })
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_v02_executor_sections_schema_and_direct_reject'
  const ctx = new Context()
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolsService)
  const greet = defineTool({
    name: 'greet',
    description: 'Greet user',
    parameters: { name: { type: 'string', required: true } },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value) }],
    },
    execute: async args => `hi ${args.name}`,
  })
  ctx.tools.register(greet)

  let curRuntime: Record<string, unknown> | undefined = {
    language: 'typescript',
    programFormat: 'function-body',
    retainsState: false,
    executionInstructions: 'Use await.',
    sandboxMode: 'workspace-write',
    timeout: { defaultMs: 120000, maxMs: 300000 },
    resolve: (input: Record<string, unknown>) => ({ ...input, timeoutMs: 60000 }),
    run: async () => ({ logs: [], value: 'ok' }),
    release: async () => {},
  }
  const origGet = ctx.get.bind(ctx)
  ;(ctx as unknown as { get: (k: string) => unknown }).get = (k: string) => k === 'ptcRuntime' ? curRuntime : origGet(k)

  const exec = new PtcExecutor(ctx, {})
  const tsDesc = exec.describe([greet])
  const tsSchema = tsDesc.schemas[0]!
  const tsProps = Object.keys((tsSchema.parameters as { properties: Record<string, unknown> }).properties).sort()

  curRuntime = {
    language: 'python',
    programFormat: 'repl',
    retainsState: false,
    executionInstructions: '',
    sandboxMode: undefined,
    timeout: undefined,
    resolve: (input: Record<string, unknown>) => ({ ...input, timeoutMs: 60000 }),
    run: async () => ({ logs: [], value: 'ok' }),
    release: async () => {},
  }
  const pyDesc = exec.describe([greet])
  const pySchema = pyDesc.schemas[0]!
  const pyProps = Object.keys((pySchema.parameters as { properties: Record<string, unknown> }).properties).sort()
  const sec0 = exec.sections[0]!
  const sec1 = exec.sections[1]!
  const sec1Text = typeof sec1.text === 'function' ? sec1.text([greet]) : sec1.text

  emit(id, 1, 'sections_and_dynamic_describe', {
    plugin_name: name,
    inject_len: inject.length,
    known_names: tsDesc.knownNames,
    ts_has_fn: tsSchema.description.includes('BODY of an async function'),
    ts_has_instr: tsSchema.description.includes('Use await.'),
    ts_has_esc: tsSchema.description.includes('sandbox escalation approves'),
    ts_props: tsProps,
    py_has_python: pySchema.description.includes('Execute a Python program'),
    py_has_instr: pySchema.description.includes('Use await.'),
    py_has_esc: pySchema.description.includes('sandbox escalation approves'),
    py_props: pyProps,
    sec0_name: sec0.name,
    sec0_has_only: String(sec0.text).includes('`run_code` is the only tool you can call directly'),
    sec1_name: sec1.name,
    sec1_has_py: sec1Text.includes('async def greet'),
  })

  curRuntime = undefined
  let missingErr = false
  try {
    exec.describe([greet])
  } catch (err) {
    missingErr = err instanceof Error && err.message.includes('mode "ptc" requires a PTC runtime')
  }
  curRuntime = { language: 'ruby', programFormat: 'repl', retainsState: false }
  let unsupportedErr = false
  try {
    exec.describe([greet])
  } catch (err) {
    unsupportedErr = err instanceof Error && err.message.includes('no SDK renderer registered for runtime language "ruby"')
  }
  curRuntime = {
    language: 'typescript',
    programFormat: 'function-body',
    retainsState: false,
    executionInstructions: '',
    sandboxMode: undefined,
    timeout: undefined,
    resolve: (input: Record<string, unknown>) => ({ ...input, timeoutMs: 60000 }),
    run: async () => ({ logs: [], value: 'ok' }),
    release: async () => {},
  }
  apply(ctx, {})
  const batch = await exec.execute({
    calls: [{ type: 'tool-call', id: ToolCallId('c1'), name: 'greet', arguments: JSON.stringify({ name: 'a' }) }],
    signal: new AbortController().signal,
  })
  const r0 = batch.results[0]!.result
  emit(id, 2, 'runtime_errors_and_direct_reject', {
    missing_err: missingErr,
    unsupported_err: unsupportedErr,
    direct_is_err: r0.isError,
    direct_has_msg: r0.isError && r0.error.message.includes('only `run_code` is callable directly'),
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_v03_run_code_bridge_scheduler_and_limit'
  const ctx = new Context()
  await ctx.plugin(Sessions)
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolsService)
  const session = ctx.sessions.create(SessionId('ptc-bridge'))
  const agent = {
    session,
    ctx,
    inject: () => {},
  }
  const echo = defineTool({
    name: 'echo',
    description: 'Echo text',
    isConcurrencySafe: () => true,
    parameters: { msg: { type: 'string', required: true } },
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { echoed: { type: 'string' } } },
      render: (_args, value) => [{ type: 'text', text: String((value as { echoed: string }).echoed) }],
    },
    execute: async args => ({ echoed: args.msg }),
  })
  const imgTool = defineTool({
    name: 'img_tool',
    description: 'Return image',
    parameters: {},
    output: {
      schema: { type: 'string' },
      render: () => [{ type: 'image', mediaType: 'image/png', data: 'AAAA' }],
    },
    execute: async () => 'img-ok',
  })
  ctx.tools.register(echo)
  ctx.tools.register(imgTool)
  ctx.on('tools/ptc-dispatch-log', (dispatch) => {
    if (dispatch.name === 'echo') throw new Error('spill boom')
    return dispatch.content
  })
  ctx.on('tools/post-execute', (exec, result, next) => {
    if (exec.name === 'img_tool' && !result.isError) {
      return {
        kind: 'accept',
        additionalContexts: [{ role: 'user', content: [{ type: 'text', text: 'extra-ctx' }], source: { kind: 'tool' } }],
      }
    }
    return next()
  })

  const runLogEvents: string[] = []
  ctx.on('session/event', (_s, ev) => {
    if (ev.type === 'tool/ptc-dispatch-start' || ev.type === 'tool/ptc-dispatch') {
      runLogEvents.push(`${ev.type}:${(ev.data as { name: string }).name}`)
    }
  }, { global: true })

  let stepMode = 'bridge'
  let limitHit = false
  let badJsonErr = false
  let okCall = ''
  const runtime = {
    language: 'typescript' as const,
    programFormat: 'function-body' as const,
    retainsState: false,
    executionInstructions: '',
    sandboxMode: undefined,
    timeout: { defaultMs: 60000, maxMs: 120000 },
    resolve: (input: Record<string, unknown>) => ({ ...input, timeoutMs: 60000 }),
    run: async (spec: { bindings: Array<{ functions: Record<string, (a: unknown) => Promise<unknown>> }> }) => {
      const fns = spec.bindings[0]!.functions
      if (stepMode === 'bridge') {
        const e = await fns.echo!({ msg: 'hi' }) as { echoed: string }
        const im = await fns.img_tool!({})
        return { logs: ['log1'], value: { ok: e.echoed, im } }
      }
      try {
        await fns.echo!(undefined)
      } catch (err) {
        badJsonErr = err instanceof Error && err.message.includes('tool arguments must be lossless JSON')
      }
      const e2 = await fns.echo!({ msg: 'ok' }) as { echoed: string }
      okCall = e2.echoed
      try {
        await fns.echo!({ msg: 'over' })
      } catch (err) {
        limitHit = err instanceof Error && err.message.includes('exceeded its limit of 2 tool calls')
      }
      return { logs: ['partial'], error: { kind: 'abort', message: 'aborted' } }
    },
    release: async () => {},
  }
  const workingDir = { ensure: async () => '/work' }
  const origGet = ctx.get.bind(ctx)
  ;(ctx as unknown as { get: (k: string) => unknown }).get = (k: string) => {
    if (k === 'ptcRuntime') return runtime
    if (k === 'workingDirectory') return workingDir
    return origGet(k)
  }

  const exec = new PtcExecutor(ctx, { maxSubCallsPerMinute: 2, maxParallelSubCalls: 2 })
  const batch1 = await exec.execute({
    calls: [{ type: 'tool-call', id: ToolCallId('rc1'), name: 'run_code', arguments: JSON.stringify({ code: 'x', description: 'Run bridge' }) }],
    agent: agent as never,
    signal: new AbortController().signal,
  } as never)
  const r1 = batch1.results[0]!.result
  const r1Text = !r1.isError ? (r1.content[0] as { text: string }).text : ''
  emit(id, 1, 'bridge_dispatch_log_and_deferrals', {
    is_err: r1.isError,
    event_count: runLogEvents.length,
    deferred_count: batch1.additionalContexts.length,
    render_has_log: r1Text.includes('log1'),
    render_has_ok: r1Text.includes('"ok": "hi"'),
  })

  stepMode = 'limit'
  const batch2 = await exec.execute({
    calls: [{ type: 'tool-call', id: ToolCallId('rc2'), name: 'run_code', arguments: JSON.stringify({ code: 'y', description: 'Hit limit' }) }],
    agent: agent as never,
    signal: new AbortController().signal,
  } as never)
  const r2 = batch2.results[0]!.result
  const rcDef = createRunCodeTool(ctx, {} as never, { maxSubCallsPerMinute: 2, maxParallelSubCalls: 2 }, new PtcCalls(ctx))
  const renPart = rcDef.output.render({}, { logs: [], sandbox: { mode: 'read-only', denied: true, enforcement: 'partial' } })[0] as { text: string }
  const renEmpty = rcDef.output.render({}, { logs: [] })[0] as { text: string }
  emit(id, 2, 'limit_json_reject_and_output_render', {
    bad_json_err: badJsonErr,
    ok_call: okCall,
    limit_hit: limitHit,
    outer_is_err: r2.isError,
    outer_has_limit: r2.isError && r2.error.message.includes('exceeded its limit of 2 tool calls'),
    outer_has_logs: r2.isError && r2.error.message.includes('Captured output:\npartial'),
    render_partial: renPart.text.includes('partial on this host'),
    render_denied: renPart.text.includes('denied an operation'),
    render_empty: renEmpty.text === '(run_code completed with no output)',
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_v04_escalation_abort_and_reset'
  const ctx = new Context()
  await ctx.plugin(Sessions)
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolsService)
  const session = ctx.sessions.create(SessionId('ptc-rst'))
  const notices: Array<{ source: { kind: string }; content: Array<{ text: string }> }> = []
  const agent = {
    session,
    ctx,
    inject: (m: { source: { kind: string }; content: Array<{ text: string }> }) => { notices.push(m) },
  }
  let releaseCalls = 0
  let releaseShouldFail = false
  let activeAbortCtrl: AbortController | undefined
  let curRuntime: Record<string, unknown> = {
    language: 'typescript',
    programFormat: 'function-body',
    retainsState: false,
    executionInstructions: '',
    sandboxMode: undefined,
    timeout: undefined,
    resolve: (input: Record<string, unknown>) => ({ ...input, timeoutMs: 60000 }),
    run: async () => {
      activeAbortCtrl?.abort()
      return { logs: [], error: { kind: 'abort', message: 'stop' } }
    },
    release: async () => {
      releaseCalls += 1
      if (releaseShouldFail) throw new Error('boom')
    },
  }
  const workingDir = { ensure: async () => '/work' }
  const origGet = ctx.get.bind(ctx)
  ;(ctx as unknown as { get: (k: string) => unknown }).get = (k: string) => {
    if (k === 'ptcRuntime') return curRuntime
    if (k === 'workingDirectory') return workingDir
    return origGet(k)
  }

  const exec = new PtcExecutor(ctx, {})
  const bDesc = await exec.execute({
    calls: [{ type: 'tool-call', id: ToolCallId('d1'), name: 'run_code', arguments: JSON.stringify({ code: 'x', description: '   ' }) }],
    signal: new AbortController().signal,
  })
  const bNoTmo = await exec.execute({
    calls: [{ type: 'tool-call', id: ToolCallId('t1'), name: 'run_code', arguments: JSON.stringify({ code: 'x', description: 'tmo', timeoutMs: 1000 }) }],
    signal: new AbortController().signal,
  })
  curRuntime.timeout = { defaultMs: 60000, maxMs: 120000 }
  const bBadTmo = await exec.execute({
    calls: [{ type: 'tool-call', id: ToolCallId('t2'), name: 'run_code', arguments: JSON.stringify({ code: 'x', description: 'tmo', timeoutMs: -5 }) }],
    signal: new AbortController().signal,
  })
  const ac1 = new AbortController()
  activeAbortCtrl = ac1
  const bAbNo = await exec.execute({
    calls: [{ type: 'tool-call', id: ToolCallId('a1'), name: 'run_code', arguments: JSON.stringify({ code: 'x', description: 'ab' }) }],
    signal: ac1.signal,
  })
  curRuntime.retainsState = true
  const ac2 = new AbortController()
  activeAbortCtrl = ac2
  const bAbYes = await exec.execute({
    calls: [{ type: 'tool-call', id: ToolCallId('a2'), name: 'run_code', arguments: JSON.stringify({ code: 'x', description: 'ab' }) }],
    signal: ac2.signal,
  })
  activeAbortCtrl = undefined
  const rNo = bAbNo.results[0]!.result
  const rYes = bAbYes.results[0]!.result
  const rDesc = bDesc.results[0]!.result
  const rNoTmo = bNoTmo.results[0]!.result
  const rBadTmo = bBadTmo.results[0]!.result
  emit(id, 1, 'validation_abort_and_sandbox_error', {
    desc_err: rDesc.isError && rDesc.error.message.includes('invalid description'),
    no_tmo_err: rNoTmo.isError && rNoTmo.error.message.includes('timeoutMs is not available'),
    bad_tmo_err: rBadTmo.isError && rBadTmo.error.message.includes('invalid timeoutMs'),
    abort_code_no: rNo.isError ? rNo.error.info?.code : '',
    abort_msg_no_retain: rNo.isError ? rNo.error.message : '',
    abort_msg_retain: rYes.isError ? rYes.error.message : '',
  })

  curRuntime.retainsState = false
  let nonRetainErr = false
  try {
    await exec.reset(agent as never)
  } catch (err) {
    nonRetainErr = err instanceof CodeResetFailedError && err.message.includes('does not retain')
  }
  curRuntime.retainsState = true
  const _rtCheck = requirePtcRuntime(ctx)
  await exec.reset(agent as never)
  const retainReleased = releaseCalls === 1
  const noticeKind = notices[0]?.source.kind ?? ''
  const noticeHasText = notices[0]?.content[0]?.text.includes('retained variables cleared') ?? false

  releaseShouldFail = true
  let failIsResetErr = false
  let failHasMsg = false
  try {
    await exec.reset(agent as never)
  } catch (err) {
    failIsResetErr = err instanceof CodeResetFailedError
    failHasMsg = err instanceof Error && err.message.includes('Program environment reset failed: boom')
  }
  releaseShouldFail = false
  await exec.reset(agent as never)
  emit(id, 2, 'reset_lifecycle', {
    has_rt: _rtCheck.language === 'typescript',
    non_retain_err: nonRetainErr,
    retain_released: retainReleased,
    notice_kind: noticeKind,
    notice_has_text: noticeHasText,
    fail_is_reset_err: failIsResetErr,
    fail_has_msg: failHasMsg,
    retry_ok: releaseCalls === 3,
  })
  await ctx.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

await main()
