// Behavioral trace probe for PLAN-195 (`@deepseek-ai/dsh-tool-bash`).
import { Context } from '@deepseek-ai/cordis'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import { processJob, processOutcome, ringDelta } from './rc/packages/shell/tool-bash/src/background.ts'
import { renderJobRead, renderPromoted, renderResult } from './rc/packages/shell/tool-bash/src/render.ts'
import * as ToolBash from '@deepseek-ai/dsh-tool-bash'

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

function makeFakeExec(overrides: {
  agent?: { id: string; session: { id: string } }
  callId?: string
  rootCallId?: string
  signal?: AbortSignal
} = {}) {
  return {
    agent: overrides.agent,
    callId: overrides.callId ?? 'call-1',
    rootCallId: overrides.rootCallId ?? 'root-1',
    signal: overrides.signal ?? new AbortController().signal,
  }
}

async function mountBase(opts: {
  sandboxMode?: 'read-only' | 'workspace-write'
  includePolicy?: boolean
  config?: ToolBash.Config
  shellExecute?: (spec: Record<string, unknown>) => Promise<Record<string, unknown>>
}) {
  const ctx = new Context()
  const calls: Array<Record<string, unknown>> = []
  const warnings: string[] = []
  await ctx.plugin(SystemPrompt, { personaPrefix: '' })
  await ctx.plugin(ToolRuntime)
  ctx.provide('shellEnv', {
    collect: () => ({ DSH_TEST: '1' }),
  } as never)
  ctx.provide('workingDirectory', {
    ensure: async () => 'C:\\ws',
  } as never)
  if (opts.includePolicy) {
    ctx.provide('sandboxPolicy', {
      resolve: () => ({ mode: opts.sandboxMode ?? 'read-only', workspaceRoot: 'C:\\ws' }),
    } as never)
  }
  ctx.provide('shell', {
    sandboxMode: opts.sandboxMode,
    resolve: (req: Record<string, unknown>) => ({
      command: req.command,
      workdir: req.workdir ?? 'C:\\ws',
      timeoutMs: req.timeoutMs ?? 5000,
      dshEnv: req.dshEnv,
      ...(req.sandboxPolicy === undefined ? {} : { sandboxPolicy: req.sandboxPolicy }),
      ...(req.onExpiry === undefined ? {} : { onExpiry: req.onExpiry }),
      ...(req.signal === undefined ? {} : { signal: req.signal }),
    }),
    execute: async (spec: Record<string, unknown>) => {
      calls.push({
        command: spec.command,
        workdir: spec.workdir,
        timeoutMs: spec.timeoutMs,
        hasDshEnv: spec.dshEnv !== undefined,
        sandboxMode: (spec.sandboxPolicy as { mode?: string } | undefined)?.mode ?? null,
      })
      if (opts.shellExecute !== undefined) return opts.shellExecute(spec)
      return {
        status: 'completed',
        exitCode: 0,
        signal: null,
        observed: {
          stdout: { readFrom: (n: number) => ({ text: 'ok', nextOffset: n + 2, lossy: false }) },
          stderr: { readFrom: (n: number) => ({ text: '', nextOffset: n, lossy: false }) },
        },
        kill: () => {},
        done: Promise.resolve(),
        result: async () => ({
          exitCode: 0,
          signal: null,
          timedOut: false,
          aborted: false,
          timeoutMs: spec.timeoutMs,
          stdout: { text: 'hello\n', truncated: false },
          stderr: { text: '', truncated: false },
        }),
      }
    },
  } as never)
  const baseLogger = ctx.logger
  const wrappedLogger = Object.create(baseLogger) as Record<string, unknown>
  wrappedLogger.warn = (msg: string) => { warnings.push(msg) }
  wrappedLogger.error = (err: unknown) => { console.error('LOGGER_ERROR:', err) }
  Object.defineProperty(ctx, 'logger', {
    configurable: true,
    value: wrappedLogger,
  })
  return { ctx, calls, warnings }
}

function getBash(ctx: Context) {
  const def = ctx.tools.get('bash')
  if (def === undefined) throw new Error('bash tool not registered')
  return def
}

async function main(): Promise<void> {
  // Case 1: validation, render, background helpers, presentCall / presentResult
  const rOk = renderResult({
    exitCode: 0,
    signal: null,
    timedOut: false,
    timeoutMs: 5000,
    stdout: { text: 'out', truncated: true, spillPath: '/tmp/o' },
    stderr: { text: 'err', truncated: true },
    sandbox: { mode: 'read-only', denied: true },
  }, ['workspace-write'])
  const rEmpty = renderResult({
    exitCode: 1,
    signal: null,
    timedOut: true,
    stopped: 'user',
    timeoutMs: 250,
    stdout: { text: '', truncated: false },
    stderr: { text: '', truncated: false },
  }, [])
  const rSig = renderResult({
    exitCode: null,
    signal: 'SIGTERM',
    timedOut: false,
    timeoutMs: 100,
    stdout: { text: 'hi\n', truncated: false },
    stderr: { text: '', truncated: false },
  }, [])
  const rProm = renderPromoted({ output: 'partial', timeoutMs: 300, jobId: 'job-1' })
  const rJobRead = renderJobRead(
    ringDelta([{ channel: 'stdout', text: 'a' }, { channel: 'stderr', text: 'b' }]),
    true,
    ['/tmp/s1', '/tmp/s2'],
    { mode: 'read-only', denied: true },
    ['workspace-write'],
  )
  const rJobRf = renderJobRead('x', false, [], { mode: 'read-only', denied: false, runnerFailed: true }, [])
  const rJobUndenied = renderJobRead('ok', false, [], { denied: false } as never, [])
  const outKilled = processOutcome({ status: 'killed', signal: 'SIGKILL', sandbox: { mode: 'read-only', denied: true } }, ['workspace-write'])
  const outDone = processOutcome({ status: 'completed', exitCode: 2 }, [])
  const thrownJob = processJob(
    async () => ({
      done: Promise.resolve(),
      kill: () => {},
      observed: { stdout: { readFrom: (n: number) => ({ text: '', nextOffset: n, lossy: false }) }, stderr: { readFrom: (n: number) => ({ text: '', nextOffset: n, lossy: false }) } },
      status: 'completed',
    }) as never,
    () => { throw new Error('outcome-boom') },
  )
  const outThrowRes = await thrownJob.done
  const outThrowHasFailure = thrownJob.failure() !== undefined
  emit('case_1_validation_render_and_present', 1, 'render_and_bg', {
    name: ToolBash.name,
    inject: ToolBash.inject,
    rOk,
    rEmpty,
    rSig,
    rProm,
    rJobRead,
    rJobRf,
    rJobUndenied,
    outKilled,
    outDone,
    outThrowRes,
    outThrowHasFailure,
  })

  const { ctx: c1 } = await mountBase({})
  ToolBash.apply(c1, {})
  const t1 = getBash(c1)
  const eCmd = await captureAsyncErr(() => t1.execute({ description: 'd', command: '  \t ' }, makeFakeExec()) as Promise<unknown>)
  const eDesc = await captureAsyncErr(() => t1.execute({ description: ' ', command: 'echo 1' }, makeFakeExec()) as Promise<unknown>)
  const eTms = await captureAsyncErr(() => t1.execute({ description: 'd', command: 'echo 1', timeoutMs: -5 }, makeFakeExec()) as Promise<unknown>)
  const eNan = await captureAsyncErr(() => t1.execute({ description: 'd', command: 'echo 1', timeoutMs: Number.NaN }, makeFakeExec()) as Promise<unknown>)
  const rBlankJust = await t1.execute({ description: 'd', command: 'echo 1', justification: '   ' }, makeFakeExec()) as { kind?: string }
  const pcTerm = t1.presentCall!({ description: 'list', command: 'ls', workdir: 'sub' })
  const pcBg = t1.presentCall!({ description: 'watch', command: 'tail', run_in_background: true })
  const prOk = t1.presentResult!({ description: 'd', command: 'ls' }, { content: [{ type: 'text', text: 'hi\n[exit code: 2]' }], isError: false })
  const prErr = t1.presentResult!({ description: 'd', command: 'ls' }, { content: [{ type: 'text', text: 'boom\n\n' }], isError: true })
  const prBg = t1.presentResult!({ description: 'd', command: 'ls', run_in_background: true }, { content: [{ type: 'text', text: 'started background job j1\n' }], isError: false })
  const prProm = t1.presentResult!({ description: 'd', command: 'ls' }, { content: [{ type: 'text', text: 'part\n' }], value: { kind: 'promoted' }, isError: false } as never)
  const prNone = t1.presentResult!({}, { content: [], isError: false })
  const prNonText = t1.presentResult!({}, { content: [{ type: 'image' }], isError: false } as never)
  const prBadBlock = t1.presentResult!({}, { content: [undefined], isError: false } as never)
  emit('case_1_validation_render_and_present', 2, 'validate_and_present', {
    eCmd,
    eDesc,
    eTms,
    eNan,
    blankJustOk: rBlankJust.kind === 'foreground',
    pcTerm,
    pcBg,
    prOk,
    prErr,
    prBg,
    prProm,
    prNone,
    prNonText,
    prBadBlock,
  })
  console.log('CASE_PASS|case_1_validation_render_and_present')

  // Case 2: foreground execution, abort, launchFailure, sandbox escalation
  const { ctx: c2Missing } = await mountBase({ sandboxMode: 'read-only', includePolicy: false })
  const missingPolicyErr = captureErr(() => ToolBash.apply(c2Missing, {}))

  let modeCase = 'ok'
  const { ctx: c2, calls: c2Calls } = await mountBase({
    sandboxMode: 'read-only',
    includePolicy: true,
    shellExecute: async (spec) => {
      if (modeCase === 'aborted') {
        return {
          result: async () => ({
            exitCode: null, signal: null, timedOut: false, aborted: true, timeoutMs: spec.timeoutMs,
            stdout: { text: '', truncated: false }, stderr: { text: '', truncated: false },
          }),
        }
      }
      if (modeCase === 'throw') {
        const e = Object.assign(new Error('spawn nope'), { code: 'ENOENT' })
        throw e
      }
      return {
        result: async () => ({
          exitCode: 0, signal: null, timedOut: false, aborted: false, timeoutMs: spec.timeoutMs,
          stdout: { text: 'ran\n', truncated: false },
          stderr: { text: '', truncated: false },
          sandbox: { mode: (spec.sandboxPolicy as { mode: string }).mode, denied: false },
        }),
      }
    },
  })
  c2.provide('approval', {
    request: async () => 'allowed-once',
  } as never)
  ToolBash.apply(c2, {})
  const t2 = getBash(c2)
  const agent = { id: 'a1', session: { id: 's1' } }
  const rRel = await t2.execute({ description: 'run rel', command: 'echo 1', workdir: 'a/../b' }, makeFakeExec({ agent }))
  const rAbs = await t2.execute({ description: 'run abs', command: 'echo 2', workdir: 'C:\\Work' }, makeFakeExec({ agent }))
  const { ctx: c2Same } = await mountBase({
    sandboxMode: 'workspace-write',
    includePolicy: true,
    shellExecute: async (spec) => ({
      result: async () => ({
        exitCode: 0, signal: null, timedOut: false, aborted: false, timeoutMs: spec.timeoutMs,
        stdout: { text: 'ran\n', truncated: false },
        stderr: { text: '', truncated: false },
        sandbox: { mode: (spec.sandboxPolicy as { mode: string }).mode, denied: false },
      }),
    }),
  })
  ToolBash.apply(c2Same, {})
  const rSame = await getBash(c2Same).execute({ description: 'run same mode', command: 'echo same', sandbox_permissions: 'workspace-write' }, makeFakeExec({ agent }))
  const rEsc = await t2.execute({
    description: 'run esc',
    command: 'echo 3',
    sandbox_permissions: 'workspace-write',
    justification: 'need write',
  }, makeFakeExec({ agent }))
  emit('case_2_foreground_sandbox_and_errors', 1, 'foreground_and_escalation', {
    missingPolicyErr,
    calls: c2Calls,
    rRel,
    rAbs,
    rSame,
    rEsc,
    meta: t2.output!.presentationMeta!({}, rRel as never),
    rendered: t2.output!.render!({}, rRel as never),
    description: t2.description,
  })

  modeCase = 'aborted'
  const abortResErr = await captureAsyncErr(() => t2.execute({ description: 'ab', command: 'echo ab' }, makeFakeExec()) as Promise<unknown>)
  modeCase = 'throw'
  const spawnErr = await captureAsyncErr(() => t2.execute({ description: 'sp', command: 'echo sp' }, makeFakeExec()) as Promise<unknown>)
  const ac = new AbortController()
  const reason = new Error('caller cancel')
  ac.abort(reason)
  const sameReasonErr = await captureAsyncErr(async () => {
    const { ctx: c2r } = await mountBase({
      shellExecute: async () => { throw reason },
    })
    ToolBash.apply(c2r, {})
    const tr = getBash(c2r)
    try {
      return await tr.execute({ description: 'cr', command: 'echo cr' }, makeFakeExec({ signal: ac.signal }))
    }
  })
  const { ctx: c2u } = await mountBase({})
  ToolBash.apply(c2u, {})
  const escUnavailErr = await captureAsyncErr(() => getBash(c2u).execute({
    description: 'no esc',
    command: 'echo no',
    sandbox_permissions: 'workspace-write',
    justification: 'try',
  }, makeFakeExec()) as Promise<unknown>)
  emit('case_2_foreground_sandbox_and_errors', 2, 'errors', {
    abortResErr,
    spawnErr,
    sameReasonErr,
    escUnavailErr,
  })
  console.log('CASE_PASS|case_2_foreground_sandbox_and_errors')

  // Case 3: jobs surface, background execution, promotion, prep timeout, refusal fallback
  const { ctx: c3Off } = await mountBase({})
  ToolBash.apply(c3Off, { enableRunInBackground: false })
  const bgDisabledErr = await captureAsyncErr(() => getBash(c3Off).execute({
    description: 'bg off',
    command: 'echo x',
    run_in_background: true,
  }, makeFakeExec()) as Promise<unknown>)

  let jobMode = 'bg'
  let jobSeq = 0
  let resolveSpawned: (() => void) | undefined
  let spawnedPromise = Promise.resolve()
  let lastDone: Promise<unknown> = Promise.resolve()
  const removed: string[] = []
  const killed: Array<{ id: string; reason: string }> = []
  const fakeJobs = {
    start: (opts: { run: () => { done: Promise<unknown>; cancel: (r: string) => void } }) => {
      if (jobMode === 'refuse') throw new Error('limit reached')
      const id = `job-${++jobSeq}`
      if (jobMode === 'promoted') {
        spawnedPromise = new Promise<void>((r) => { resolveSpawned = r })
      } else {
        spawnedPromise = Promise.resolve()
        resolveSpawned = undefined
      }
      lastDone = opts.run().done
      return id
    },
    wait: async () => {
      if (jobMode === 'prep-timeout') return { status: 'running', detail: '' }
      if (jobMode === 'promoted') {
        await spawnedPromise
        await Promise.resolve()
        return { status: 'running', detail: '' }
      }
      await lastDone
      return { status: 'completed', detail: 'exit code: 0' }
    },
    kill: (id: string, _owner: unknown, reason: string) => {
      killed.push({ id, reason })
    },
    remove: (id: string) => {
      removed.push(id)
    },
    read: (id: string) => ({
      chunks: [{ channel: 'stdout', text: 'line1' }, { channel: 'stderr', text: 'warn1' }],
      lossy: true,
      job: { id, output: { spillPaths: ['/tmp/job.log'] } },
    }),
  }

  const { ctx: c3, warnings: c3Warnings } = await mountBase({
    shellExecute: async (spec) => {
      if (jobMode === 'prep-timeout') {
        await new Promise(() => {})
      }
      resolveSpawned?.()
      resolveSpawned = undefined
      return {
        status: 'completed',
        exitCode: 0,
        signal: null,
        sandbox: undefined,
        observed: {
          stdout: { readFrom: (n: number) => ({ text: '', nextOffset: n, lossy: false }) },
          stderr: { readFrom: (n: number) => ({ text: '', nextOffset: n, lossy: false }) },
        },
        kill: () => {},
        done: Promise.resolve(),
        result: async () => ({
          exitCode: 0, signal: null, timedOut: false, aborted: false, timeoutMs: spec.timeoutMs,
          stdout: { text: 'settled\n', truncated: false },
          stderr: { text: '', truncated: false },
        }),
      }
    },
  })
  ToolBash.apply(c3, {})
  const bgNoJobsErr = await captureAsyncErr(() => getBash(c3).execute({
    description: 'bg no jobs',
    command: 'echo x',
    run_in_background: true,
  }, makeFakeExec()) as Promise<unknown>)
  const hasBgBefore = 'run_in_background' in ((getBash(c3).parameters as { properties: Record<string, unknown> }).properties)

  const jobDispose = c3.provide('jobs', fakeJobs as never)
  await new Promise((resolve) => setTimeout(resolve, 0))
  const hasBgWithJobs = 'run_in_background' in ((getBash(c3).parameters as { properties: Record<string, unknown> }).properties)
  const rBg = await getBash(c3).execute({
    description: 'bg run',
    command: 'sleep 1',
    run_in_background: true,
  }, makeFakeExec())
  const rBgRender = getBash(c3).output!.render!({}, rBg as never)
  emit('case_3_jobs_background_and_promotion', 1, 'bg_and_surface', {
    bgDisabledErr,
    bgNoJobsErr,
    hasBgBefore,
    hasBgWithJobs,
    rBg,
    rBgRender,
  })

  jobMode = 'settle'
  const rSettle = await getBash(c3).execute({ description: 'fg settle', command: 'echo ok' }, makeFakeExec())
  jobMode = 'promoted'
  const rPromoted = await getBash(c3).execute({ description: 'fg promote', command: 'echo slow', timeoutMs: 120 }, makeFakeExec())
  const rPromRender = getBash(c3).output!.render!({}, rPromoted as never)
  jobMode = 'prep-timeout'
  const rPrep = await getBash(c3).execute({ description: 'fg prep', command: 'echo prep', timeoutMs: 50 }, makeFakeExec())
  jobMode = 'refuse'
  const rRefuse = await getBash(c3).execute({ description: 'fg refuse', command: 'echo ref' }, makeFakeExec())
  jobDispose()
  await new Promise((resolve) => setTimeout(resolve, 0))
  const hasBgAfter = 'run_in_background' in ((getBash(c3).parameters as { properties: Record<string, unknown> }).properties)
  emit('case_3_jobs_background_and_promotion', 2, 'promotion_and_fallback', {
    rSettle,
    rPromoted,
    rPromRender,
    rPrep,
    rRefuse,
    removed,
    killed,
    warningCount: c3Warnings.length,
    hasBgAfter,
  })
  console.log('CASE_PASS|case_3_jobs_background_and_promotion')
}

await main()
console.log('ALL_SPEC_PASS|3')
