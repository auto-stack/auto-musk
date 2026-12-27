import { Context } from './rc/vendor/cordis/src/index.ts'
import * as ToolJobs from './rc/packages/jobs/tool-jobs/src/index.ts'
import { jobDetail, publicJob, renderModelDelta, statusLine } from './rc/packages/jobs/tool-jobs/src/render.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function errMsg(fn: () => Promise<any> | any): Promise<string> {
  try {
    await fn()
    return ''
  } catch (e: any) {
    return String(e?.message ?? e)
  }
}

function makeJob(id: string, opts: any = {}) {
  return {
    id,
    kind: opts.kind ?? 'shell',
    label: opts.label ?? 'echo hi',
    status: opts.status ?? 'running',
    ...(opts.progress !== undefined ? { progress: opts.progress } : {}),
    ...(opts.detail !== undefined ? { detail: opts.detail } : {}),
    startedAt: opts.startedAt ?? 100,
    ...(opts.finishedAt !== undefined ? { finishedAt: opts.finishedAt } : {}),
    ...(opts.owner !== undefined ? { owner: opts.owner } : {}),
    output: { total: opts.total ?? 0, ...(opts.spillPaths !== undefined ? { spillPaths: opts.spillPaths } : {}) },
    ...(opts.outputLimitBytes !== undefined ? { outputLimitBytes: opts.outputLimitBytes } : {}),
  }
}

function makeOkSignal() {
  return new AbortController().signal
}

async function makeHarness(cfg: any = {}, opts: any = {}) {
  const ctx = new Context() as any
  const state: any = {
    tools: {} as Record<string, any>,
    sections: [] as any[],
    attached: [] as string[],
    subCb: undefined as any,
    jobs: new Map<string, any>(),
    reads: new Map<string, any>(),
    kills: [] as any[],
    waits: [] as any[],
    waitImpl: opts.waitImpl,
    agents: new Map<string, any>(),
  }
  ctx.provide('agents', {
    get(id: string) { return state.agents.get(id) },
  })
  ctx.provide('tools', {
    register(def: any) {
      state.tools[def.name] = def
      return () => {}
    },
  })
  ctx.provide('systemPrompt', {
    getSectionOrder(_name: string) { return 1600 },
    section(sec: any) {
      state.sections.push(sec)
      return () => {}
    },
  })
  ctx.provide('jobs', {
    attachController(nm: string) { state.attached.push(nm) },
    list(_owner?: string) { return Array.from(state.jobs.values()) },
    get(id: string, _owner?: string) { return state.jobs.get(id) },
    read(id: string, _owner?: string) {
      const r = state.reads.get(id)
      const job = state.jobs.get(id)
      return {
        job,
        chunks: r?.chunks ?? [],
        lossy: r?.lossy ?? false,
        ...(r?.result !== undefined ? { result: r.result } : {}),
      }
    },
    kill(id: string, _owner?: string, reason?: string) {
      state.kills.push({ id, reason })
      const j = state.jobs.get(id)
      if (j && j.status === 'completed') return 'already-finished'
      return 'requested'
    },
    async wait(id: string, ms: number, owner: string | undefined, signal: AbortSignal) {
      state.waits.push({ id, ms, owner })
      if (state.waitImpl) return state.waitImpl(id, ms, owner, signal)
      return undefined
    },
    events: {
      subscribe(_opts: any, cb: any) {
        state.subCb = cb
        return () => {}
      },
    },
  })
  const fiber = ctx.plugin(ToolJobs, cfg)
  await fiber.await()
  return { ctx, state, fiber }
}

function makeAgent(id: string, status: string = 'idle') {
  const rec: any = {
    id,
    status,
    followups: [] as any[],
    injects: [] as any[],
    removed: [] as string[],
    inbox: {
      nextStep: [] as any[],
      remove(mid: string) {
        rec.removed.push(mid)
        rec.inbox.nextStep = rec.inbox.nextStep.filter((m: any) => m.id !== mid)
      },
    },
    followup(msg: any) { rec.followups.push(msg) },
    inject(msg: any) { rec.injects.push(msg) },
  }
  return rec
}

async function case1(): Promise<void> {
  const cid = 'case_1_render_and_config_validation'
  const jRun = makeJob('j1', { progress: '50%', detail: 'old', startedAt: 10 })
  const jDone = makeJob('j2', { status: 'completed', detail: 'exit 0', startedAt: 10, finishedAt: 20 })
  const pubRun = publicJob(jRun)
  const pubDone = publicJob(jDone)
  const delta1 = renderModelDelta(
    [
      { channel: 'log', text: 'skip' },
      { channel: 'stdout', text: 'hello' },
      { channel: 'stderr', text: 'oops\n' },
    ],
    false,
    [],
  )
  const delta2 = renderModelDelta(
    [{ channel: 'stdout', text: 'partial', gapBefore: true }],
    false,
    ['/tmp/a.log', '/tmp/b.log'],
  )
  const delta3 = renderModelDelta([], true, [])
  emit(cid, 1, 'render_helpers', {
    detRun: jobDetail(jRun),
    pubRun,
    slRun: statusLine(pubRun),
    slDone: statusLine(pubDone),
    delta1,
    delta2,
    delta3,
  })

  const cfgDef = ToolJobs.Config({})
  const badCap = await errMsg(() => ToolJobs.apply(new Context() as any, { waitTimeoutMs: 5000, maxWaitTimeoutMs: 1000 }))
  const badWake = await errMsg(() => ToolJobs.apply(new Context() as any, { maxConsecutiveWakes: 1.5 }))
  emit(cid, 2, 'config_and_errors', {
    name: ToolJobs.name,
    inject: ToolJobs.inject,
    cfgDef,
    badCap,
    badWake,
  })
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_tools_output_list_kill_and_finalize'
  const h = await makeHarness()
  const ag = makeAgent('sess-1', 'busy')
  h.state.agents.set('sess-1', ag)
  const jl = h.state.tools.job_list
  const jo = h.state.tools.job_output
  const jk = h.state.tools.job_kill
  const emptyList = await jl.execute({}, { agent: ag, signal: makeOkSignal() })
  const emptyRen = jl.output.render({}, emptyList)

  const j1 = makeJob('j1', { status: 'running', label: 'build', owner: 'sess-1', outputLimitBytes: 45 })
  const j2 = makeJob('j2', { status: 'completed', label: 'lint', detail: 'ok', owner: 'sess-1', finishedAt: 150 })
  h.state.jobs.set('j1', j1)
  h.state.jobs.set('j2', j2)
  h.state.reads.set('j1', { chunks: [{ channel: 'stdout', text: 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ' }] })
  const list2 = await jl.execute({}, { agent: ag, signal: makeOkSignal() })
  const listRen = jl.output.render({}, list2)
  const outRes = await jo.execute({ job_id: 'j1' }, { agent: ag, signal: makeOkSignal() })
  const outRen = jo.output.render({ job_id: 'j1' }, outRes)
  const execMeta = { name: 'job_output', arguments: { job_id: 'j1' }, agent: ag, signal: makeOkSignal() }
  await h.ctx.waterfall('tools/pre-execute', execMeta, () => undefined)
  const finalized = jo.finalizeContent(execMeta, { isError: false, value: outRes, content: outRen })
  emit(cid, 1, 'list_output_finalize', {
    attached: h.state.attached,
    sectionName: h.state.sections[0].name,
    sectionOrder: h.state.sections[0].order,
    emptyRen,
    listRen,
    outCard: jo.presentCall({ job_id: 'j1' }),
    finalized,
  })

  const badId = await errMsg(() => jo.execute({ job_id: '' }, { agent: ag, signal: makeOkSignal() }))
  const badTo = await errMsg(() => jo.execute({ job_id: 'j1', timeout_ms: 0 }, { agent: ag, signal: makeOkSignal() }))
  const k1 = await jk.execute({ job_id: 'j1', reason: 'stop' }, { agent: ag, signal: makeOkSignal() })
  const k2 = await jk.execute({ job_id: 'j2' }, { agent: ag, signal: makeOkSignal() })
  // Model-killed j1 settlement must NOT emit notice.
  h.state.subCb({ type: 'settled', cause: 'killed', awaited: false, job: makeJob('j1', { status: 'killed', owner: 'sess-1' }) })
  emit(cid, 2, 'kill_and_validation', {
    badId,
    badTo,
    k1Ren: jk.output.render({ job_id: 'j1' }, k1),
    k2Ren: jk.output.render({ job_id: 'j2' }, k2),
    agFollowups: ag.followups.length,
    agInjects: ag.injects.length,
  })
  await h.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_settlement_delivery_inline_budget_and_withdraw'
  const h = await makeHarness({ completionDelivery: 'wakeup', maxConsecutiveWakes: 1, inlineOutputBytes: 200 })
  const ag = makeAgent('sess-w', 'idle')
  h.state.agents.set('sess-w', ag)

  const j1 = makeJob('j1', { status: 'completed', label: 'line1\nline2', detail: 'ok', owner: 'sess-w', total: 6, finishedAt: 200 })
  h.state.jobs.set('j1', j1)
  h.state.reads.set('j1', { chunks: [{ channel: 'stdout', text: 'hello\n' }] })
  h.state.subCb({ type: 'settled', cause: 'completed', awaited: false, job: j1 })

  const j2 = makeJob('j2', { status: 'completed', label: 'second', detail: 'ok', owner: 'sess-w', total: 500, finishedAt: 210 })
  h.state.jobs.set('j2', j2)
  h.state.reads.set('j2', { chunks: [{ channel: 'stdout', text: 'later' }] })
  h.state.subCb({ type: 'settled', cause: 'completed', awaited: false, job: j2 })

  // User claim resets wake budget.
  h.ctx.emit('agent/inbox/claimed', { agent: ag, message: { source: { kind: 'user' } } })
  const j3 = makeJob('j3', { status: 'completed', label: 'third', detail: 'ok', owner: 'sess-w', total: 0, finishedAt: 220 })
  h.state.jobs.set('j3', j3)
  h.state.reads.set('j3', { chunks: [] })
  h.state.subCb({ type: 'settled', cause: 'completed', awaited: false, job: j3 })
  emit(cid, 1, 'delivery_and_budget', {
    followups: ag.followups.length,
    injects: ag.injects.length,
    j1Text: ag.followups[0].content[0].text,
    j1Source: ag.followups[0].source,
    j2Text: ag.injects[0].content[0].text,
    j3Text: ag.followups[1].content[0].text,
  })

  // Withdraw pending j1 via job_output prepends held text and removes from inbox.
  ag.inbox.nextStep.push(ag.followups[0])
  h.state.reads.set('j1', { chunks: [{ channel: 'stdout', text: 'more' }] })
  const w1 = await h.state.tools.job_output.execute({ job_id: 'j1' }, { agent: ag, signal: makeOkSignal() })
  // Session event logs j3 inline notice and clears it.
  h.ctx.emit('session/event', { id: 'sess-w' }, { type: 'user/message', data: { id: ag.followups[1].id, source: { kind: 'tool-jobs' } } })
  const w3 = await h.state.tools.job_output.execute({ job_id: 'j3' }, { agent: ag, signal: makeOkSignal() })
  emit(cid, 2, 'withdraw_and_session_log', {
    w1Text: w1.text,
    removedCount: ag.removed.length,
    w3Text: w3.text,
  })
  await h.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function case4(): Promise<void> {
  const cid = 'case_4_wait_steer_release_and_suppression'
  let capturedCtx: any
  const h = await makeHarness({ waitTimeoutMs: 5000, maxWaitTimeoutMs: 10000 })
  capturedCtx = h.ctx
  const ag = makeAgent('sess-s', 'busy')
  h.state.agents.set('sess-s', ag)
  const j1 = makeJob('j1', { status: 'running', progress: 'tick 1', owner: 'sess-s' })
  h.state.jobs.set('j1', j1)
  h.state.reads.set('j1', { chunks: [{ channel: 'stdout', text: 'line' }] })

  h.state.waitImpl = (_id: string, _ms: number, _owner: any, signal: AbortSignal) => new Promise((resolve, reject) => {
    // Non-user insertion must NOT abort wait.
    ag.inbox.nextStep.push({ id: 'sys-1', source: { kind: 'tool-jobs' } })
    capturedCtx.emit('agent/inbox/inserted', { agent: ag })
    if (signal.aborted) { reject(new Error('unexpected non-user abort')); return }
    // User steer aborts wait early.
    ag.inbox.nextStep.push({ id: 'usr-1', source: { kind: 'user' } })
    signal.addEventListener('abort', () => {
      // Simulate job settling during released-read window.
      h.state.subCb({ type: 'settled', cause: 'completed', awaited: false, job: makeJob('j1', { status: 'completed', owner: 'sess-s' }) })
      reject(new Error('cancelled'))
    })
    capturedCtx.emit('agent/inbox/inserted', { agent: ag })
    setTimeout(() => resolve(undefined), 50)
  })
  const res = await h.state.tools.job_output.execute({ job_id: 'j1', wait: true, timeout_ms: 99999 }, { agent: ag, signal: makeOkSignal() })
  emit(cid, 1, 'wait_clamp_and_steer', {
    clampedMs: h.state.waits[0].ms,
    detail: res.job.detail,
    suppressedFollowups: ag.followups.length,
    suppressedInjects: ag.injects.length,
  })

  // Fit truncation notice tiers.
  const ag2 = makeAgent('sess-t', 'idle')
  h.state.agents.set('sess-t', ag2)
  const jc = makeJob('abcdefghij', { status: 'completed', label: 'very long label', owner: 'sess-t', outputLimitBytes: 35 })
  const jt = makeJob('t2', { status: 'completed', label: 'very long label', owner: 'sess-t', outputLimitBytes: 4 })
  h.state.jobs.set('abcdefghij', jc)
  h.state.jobs.set('t2', jt)
  h.state.subCb({ type: 'settled', cause: 'completed', awaited: false, job: jc })
  h.state.subCb({ type: 'settled', cause: 'completed', awaited: false, job: jt })
  emit(cid, 2, 'notice_truncation_tiers', {
    compact: ag2.followups[0].content[0].text,
    tiny: ag2.followups[1].content[0].text,
  })
  await h.fiber.dispose()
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
