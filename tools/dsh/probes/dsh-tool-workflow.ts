import { apply, Config, inject, name } from './rc/packages/workflow/tool-workflow/src/index.ts'

function emit(obj: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify(obj)}`)
}

function makeHarness(cfg: Record<string, unknown>, runId: string, resultObj: any, withJobs: boolean, resultPromise?: Promise<any>) {
  const listeners = new Map<string, Array<(...args: any[]) => any>>()
  const warnings: string[] = []
  const sections: any[] = []
  const tools: Record<string, any> = {}
  const sessionEvents: any[] = []
  const progress: string[] = []
  const ring: string[] = []
  const onDisposers: Array<() => void> = []
  let disposedCount = 0
  let jobHandle: any

  const resolved = Config(cfg)
  const jobs = withJobs
    ? {
        start(spec: any) {
          const jh = {
            updateProgress(p: string) { progress.push(p) },
            append(chunk: string, _opts?: any) { ring.push(chunk) },
          }
          jobHandle = spec.run(jh)
          return 'job-1'
        },
      }
    : undefined

  const ctx: any = {
    on(ev: string, cb: (...args: any[]) => any) {
      const list = listeners.get(ev) ?? []
      list.push(cb)
      listeners.set(ev, list)
      const disp = () => { disposedCount += 1 }
      onDisposers.push(disp)
      return disp
    },
    get(key: string) {
      if (key === 'jobs') return jobs
      return undefined
    },
    logger: {
      warn(msg: string) { warnings.push(msg) },
    },
    systemPrompt: {
      getSectionOrder(_name: string) { return 2600 },
      section(sec: any) { sections.push(sec); return () => {} },
    },
    tools: {
      register(def: any) { tools[def.name] = def; return () => {} },
    },
    workflowEngine: {
      start(opts: any) {
        return {
          id: runId,
          meta: opts.meta,
          result: resultPromise ?? Promise.resolve(resultObj),
          cancel() {},
          async dispose() {},
        }
      },
    },
  }

  apply(ctx, resolved)
  return {
    tools,
    sections,
    warnings,
    sessionEvents,
    progress,
    ring,
    getJobHandle: () => jobHandle,
    dispose: () => {
      for (const disp of onDisposers) disp()
    },
    getDisposedCount: () => disposedCount,
    emit(ev: string, ...args: any[]) {
      for (const cb of listeners.get(ev) ?? []) cb(...args)
    },
  }
}

function makeAgent(sessionEvents: any[], throwAppend: boolean) {
  return {
    id: 'agent-1',
    session: {
      append(type: string, data: any) {
        if (throwAppend) {
          throw {
            toString() {
              throw new Error('boom')
            },
          }
        }
        sessionEvents.push({ type, data })
      },
    },
  }
}

function makeSig() {
  return new AbortController().signal
}

function makeCallArgs(wfName: string, bg: boolean) {
  return {
    script: 'return { ok: true }',
    meta: { name: wfName, description: 'demo workflow' },
    ...(bg ? { run_in_background: true } : {}),
  }
}

async function errMsg(p: Promise<any>): Promise<string> {
  try {
    await p
    return ''
  } catch (e: any) {
    return String(e?.message ?? e)
  }
}

async function main() {
  // case 1
  {
    const h = makeHarness(
      { maxResultChars: 16 },
      'run-fg',
      { stopReason: 'completed', agentsStarted: 2, value: { summary: 'hello world long text' } },
      true,
    )
    const tool = h.tools.workflow
    const callArgs = makeCallArgs('demo-fg', false)
    const out = await tool.execute(callArgs, {
      agent: makeAgent(h.sessionEvents, false),
      signal: makeSig(),
      callId: 'c1',
      rootCallId: 'r1',
    })
    const rendered = tool.output.render(callArgs, out)
    const card = tool.presentCall(callArgs)
    const resCard = tool.presentResult(callArgs, { content: [], isError: false })
    h.dispose()

    emit({
      case: 'case_1_foreground_recorder_and_render',
      step: 1,
      op: 'foreground_recorder_and_render',
      name,
      inject: [...inject],
      outKind: out.kind,
      agentsStarted: out.agentsStarted,
      renderedText: rendered[0].text,
      callCardTitle: card.title,
      resCard: resCard.card,
      eventTypes: h.sessionEvents.map((e) => e.type),
      sectionOrder: h.sections[0].order,
      disposedCount: h.getDisposedCount(),
    })
    console.log('CASE_PASS|case_1_foreground_recorder_and_render')
  }

  // case 2
  {
    const h1 = makeHarness(
      {},
      'run-c',
      { stopReason: 'cancelled', agentsStarted: 0, error: 'user stop' },
      true,
    )
    const t1 = h1.tools.workflow
    const cancelMsg = await errMsg(t1.execute(makeCallArgs('demo-c', false), {
      agent: makeAgent(h1.sessionEvents, true),
      signal: makeSig(),
    }))
    const noAgentMsg = await errMsg(t1.execute(makeCallArgs('demo-na', false), {
      signal: makeSig(),
    }))

    const h2 = makeHarness({ enableRunInBackground: false }, 'run-off', {}, true)
    const t2 = h2.tools.workflow
    const disabledBgMsg = await errMsg(t2.execute(makeCallArgs('demo-off', true), {
      agent: makeAgent(h2.sessionEvents, false),
      signal: makeSig(),
    }))
    const hasBgParamOn = 'run_in_background' in (t1.parameters?.properties ?? {})
    const hasBgParamOff = 'run_in_background' in (t2.parameters?.properties ?? {})

    emit({
      case: 'case_2_errors_and_disabled_bg',
      step: 1,
      op: 'errors_and_disabled_bg',
      cancelMsg,
      warnCount: h1.warnings.length,
      warnText: h1.warnings[0],
      noAgentMsg,
      disabledBgMsg,
      hasBgParamOn,
      hasBgParamOff,
    })
    console.log('CASE_PASS|case_2_errors_and_disabled_bg')
  }

  // case 3
  {
    const rBg = { stopReason: 'completed', agentsStarted: 1, value: 42 }
    const hNo = makeHarness({}, 'run-nj', rBg, false)
    const tNo = hNo.tools.workflow
    const missingJobsMsg = await errMsg(tNo.execute(makeCallArgs('demo-nj', true), {
      agent: makeAgent(hNo.sessionEvents, false),
      signal: makeSig(),
    }))

    let resolveBg!: (v: any) => void
    const bgPromise = new Promise<any>((res) => { resolveBg = res })
    const h = makeHarness({}, 'run-bg', undefined, true, bgPromise)
    const tool = h.tools.workflow
    const bgVal = await tool.execute(makeCallArgs('demo-bg', true), {
      agent: makeAgent(h.sessionEvents, false),
      signal: makeSig(),
      callId: 'c2',
      rootCallId: 'r2',
    })
    h.emit('workflow/phase', { id: 'run-bg' }, 'Scan')
    h.emit('workflow/log', { id: 'run-bg' }, 'hi')
    resolveBg(rBg)
    const doneVal = await h.getJobHandle().done

    emit({
      case: 'case_3_background_mirror_and_missing_jobs',
      step: 1,
      op: 'background_mirror_and_missing_jobs',
      missingJobsMsg,
      bgKind: bgVal.kind,
      bgJobId: bgVal.jobId,
      bgRunId: bgVal.runId,
      progress: h.progress,
      ring: h.ring,
      doneStatus: doneVal.status,
      doneDetail: doneVal.detail,
      doneResult: doneVal.result,
    })
    console.log('CASE_PASS|case_3_background_mirror_and_missing_jobs')
  }
  console.log('ALL_SPEC_PASS|3')
}

await main()
