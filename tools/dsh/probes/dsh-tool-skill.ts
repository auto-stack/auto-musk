import { Context } from './rc/vendor/cordis/src/index.ts'
import * as ToolSkill from './rc/packages/skill/tool-skill/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function makeSkill(
  name: string,
  description: string,
  content: string,
  opts: {
    provider?: string
    resourceBase?: any
    modelInvocable?: boolean
    userInvocable?: boolean
  } = {},
) {
  return {
    name,
    provider: opts.provider ?? 'runtime',
    description,
    content,
    ...(opts.resourceBase !== undefined ? { resourceBase: opts.resourceBase } : {}),
    invocation: {
      modelInvocable: opts.modelInvocable ?? true,
      userInvocable: opts.userInvocable ?? true,
    },
  }
}

function makeUserMsg(id: string, text: string, kind: string = 'user', blockType: string = 'text') {
  return {
    id,
    role: 'user',
    content: [blockType === 'text' ? { type: 'text', text } : { type: blockType, data: text }],
    source: { kind },
  }
}

function makeCatalogMsg(id: string, entries: any[], incomplete?: boolean) {
  const src: any = { kind: 'skill-catalog', form: 'catalog', entries }
  if (incomplete) src.incomplete = true
  return {
    id,
    role: 'user',
    content: [{ type: 'text', text: '<system-reminder>existing</system-reminder>' }],
    source: src,
  }
}

function makeAgent(events: any[], surfaceNodes: number[]) {
  return {
    session: {
      seq: events.length,
      surface: { nodes: surfaceNodes },
      eventAt(seq: number) {
        return events[seq]
      },
    },
  }
}

function makeAbortedSignal(msg: string) {
  return {
    aborted: true,
    reason: new Error(msg),
    throwIfAborted() {
      throw this.reason
    },
  }
}

function makeOkSignal() {
  return {
    aborted: false,
    throwIfAborted() {},
  }
}

async function makeHarness(
  skillsList: any[],
  opts: {
    cfg?: any
    complete?: boolean
    shadowTool?: any
    cwd?: string
  } = {},
) {
  const ctx = new Context() as any
  const slot: { tool: any } = { tool: undefined }
  const skillsRef = { list: skillsList, complete: opts.complete ?? true }
  const shadowRef = { tool: opts.shadowTool }
  ctx.provide('agents', {})
  ctx.provide('tools', {
    register(def: any) {
      slot.tool = def
      return () => {}
    },
    get(name: string, _agent: any) {
      if (name !== 'skill') return undefined
      return shadowRef.tool !== undefined ? shadowRef.tool : slot.tool
    },
  })
  ctx.provide('workingDirectory', {
    async ensure(_agent: any, _signal: any) {
      return opts.cwd ?? '/work'
    },
  })
  ctx.provide('skills', {
    async list(_lookup: any) {
      return skillsRef.list.map(({ content: _c, ...summary }) => summary)
    },
    async snapshot(_lookup: any) {
      return {
        skills: skillsRef.list.map(({ content: _c, ...summary }) => summary),
        complete: skillsRef.complete,
      }
    },
    async get(name: string, _lookup: any) {
      return skillsRef.list.find(s => s.name === name)
    },
  })
  const fiber = ctx.plugin(ToolSkill, opts.cfg ?? {})
  await fiber.await()

  async function runPreStep(ev: any, baseDecision: any) {
    return ctx.waterfall('agent/pre-step', ev, () => baseDecision)
  }

  return { ctx, slot, skillsRef, shadowRef, fiber, runPreStep }
}

async function errMsg(fn: () => Promise<any> | any): Promise<string> {
  try {
    await fn()
    return ''
  } catch (e: any) {
    return String(e?.message ?? e)
  }
}

async function case1(): Promise<void> {
  const cid = 'case_1_metadata_config_and_tool_execution'
  const badMin = await errMsg(() => {
    const c = new Context() as any
    ToolSkill.apply(c, { catalogDescriptionMaxLength: 2 })
  })
  const badFloat = await errMsg(() => {
    const c = new Context() as any
    ToolSkill.apply(c, { catalogDescriptionMaxLength: 3.5 })
  })
  const cfgDefault = ToolSkill.Config({})

  const rb = { kind: 'directory', path: '/skills/alpha' }
  const h = await makeHarness([
    makeSkill('alpha', 'Alpha desc', 'Do alpha', { resourceBase: rb }),
    makeSkill('hidden', 'Hidden desc', 'Hidden body', { modelInvocable: false }),
  ])
  const tool = h.slot.tool
  const callCard = tool.presentCall({ name: 'alpha' })
  const res = await tool.execute({ name: 'alpha' }, { agent: makeAgent([], []), signal: makeOkSignal() })
  const rbCopied = res.resourceBase !== rb
  const rendered = tool.output.render({ name: 'alpha' }, res)
  emit(cid, 1, 'metadata_and_exec_ok', {
    name: ToolSkill.name,
    inject: ToolSkill.inject,
    cfgDefault,
    badMin,
    badFloat,
    toolName: tool.name,
    callCard,
    res,
    rbCopied,
    rendered,
  })

  const badName = await errMsg(() => tool.execute({ name: 'Bad/Name' }, { signal: makeOkSignal() }))
  const unknown = await errMsg(() => tool.execute({ name: 'missing' }, { signal: makeOkSignal() }))
  const notModel = await errMsg(() => tool.execute({ name: 'hidden' }, { signal: makeOkSignal() }))
  emit(cid, 2, 'exec_errors', { badName, unknown, notModel })
  await h.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function case2(): Promise<void> {
  const cid = 'case_2_user_slash_gesture_and_rejection'
  const h = await makeHarness([
    makeSkill('alpha', 'Alpha', 'Body A', { modelInvocable: false, userInvocable: true }),
    makeSkill('beta-one', 'Beta', 'Body B', { userInvocable: true }),
    makeSkill('no-user', 'NoUser', 'Body N', { userInvocable: false }),
  ])
  const agent = makeAgent([], [])
  const msgs = [
    makeUserMsg('m1', '/alpha /beta-one /alpha /usr/bin 5/8 /no-user /ghost'),
    makeUserMsg('m2', '/beta-one', 'external'),
    makeUserMsg('m3', '/beta-one', 'user', 'image'),
  ]
  const dec = await h.runPreStep(
    { agent, messages: msgs, signal: makeOkSignal() },
    { kind: 'allow', messages: [] },
  )
  emit(cid, 1, 'gesture_inject', {
    count: dec.messages.length,
    sources: dec.messages.map((m: any) => m.source),
    texts: dec.messages.map((m: any) => m.content[0].text),
  })

  const rej = await h.runPreStep(
    { agent, messages: [makeUserMsg('m4', '/alpha')], signal: makeOkSignal() },
    { kind: 'reject', reason: 'blocked' },
  )
  const abortErr = await errMsg(() =>
    h.runPreStep(
      { agent, messages: [makeUserMsg('m5', '/alpha')], signal: makeAbortedSignal('aborted!') },
      { kind: 'allow', messages: [] },
    ),
  )
  emit(cid, 2, 'reject_and_abort', { rej, abortErr })
  await h.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function case3(): Promise<void> {
  const cid = 'case_3_catalog_initial_dedup_update_and_incomplete'
  const h = await makeHarness(
    [
      makeSkill('alpha', '  Hello\t  <world>   line\nnext  ', 'Body A'),
      makeSkill('hidden', 'Should hide', 'H', { modelInvocable: false }),
    ],
    { cfg: { catalogDescriptionMaxLength: 20 } },
  )
  const emptyAgent = makeAgent([], [])
  const d1 = await h.runPreStep(
    { agent: emptyAgent, messages: [], signal: makeOkSignal() },
    { kind: 'allow', messages: [] },
  )
  const cat1 = d1.messages[0]

  const ev0 = { type: 'user/message', seq: 0, data: { source: cat1.source } }
  const dedupAgent = makeAgent([ev0], [0])
  const d2 = await h.runPreStep(
    { agent: dedupAgent, messages: [], signal: makeOkSignal() },
    { kind: 'allow', messages: [makeCatalogMsg('dup-pending', cat1.source.entries)] },
  )
  emit(cid, 1, 'initial_and_dedup', {
    text: cat1.content[0].text,
    source: cat1.source,
    dedupCount: d2.messages.length,
  })

  h.skillsRef.complete = false
  const dInc = await h.runPreStep(
    { agent: dedupAgent, messages: [], signal: makeOkSignal() },
    { kind: 'allow', messages: [] },
  )
  const incCat = dInc.messages[0]
  const ev1 = { type: 'user/message', seq: 1, data: { source: incCat.source } }
  const incAgent = makeAgent([ev0, ev1], [1])
  h.skillsRef.complete = true
  const dRec = await h.runPreStep(
    { agent: incAgent, messages: [], signal: makeOkSignal() },
    { kind: 'allow', messages: [] },
  )
  const badSeedAgent = makeAgent([{ type: 'user/message', seq: 0, data: { source: { kind: 'skill-catalog', entries: 'bad' } } }], [0])
  const dSeed = await h.runPreStep(
    { agent: badSeedAgent, messages: [], signal: makeOkSignal() },
    { kind: 'allow', messages: [] },
  )
  const holeAgent = {
    session: {
      seq: 1,
      surface: { nodes: [] },
      eventAt() { return undefined },
    },
  }
  const holeErr = await errMsg(() =>
    h.runPreStep({ agent: holeAgent, messages: [], signal: makeOkSignal() }, { kind: 'allow', messages: [] }),
  )
  emit(cid, 2, 'incomplete_recovery_and_errors', {
    incSource: incCat.source,
    incHasNotice: incCat.content[0].text.includes('Some skills could not be checked.'),
    recUpdate: dRec.messages[0].source.update === true,
    recIncomplete: dRec.messages[0].source.incomplete === true,
    seedIsInitial: dSeed.messages[0].source.update === undefined,
    holeErr,
  })
  await h.fiber.dispose()
  console.log(`CASE_PASS|${cid}`)
}

async function case4(): Promise<void> {
  const cid = 'case_4_tool_visibility_shadow_and_order'
  const h = await makeHarness([makeSkill('alpha', 'Alpha desc', 'Body A')])
  const emptyAgent = makeAgent([], [])
  h.shadowRef.tool = { name: 'skill' }
  const dHidden = await h.runPreStep(
    { agent: emptyAgent, messages: [], signal: makeOkSignal() },
    { kind: 'allow', messages: [] },
  )
  h.shadowRef.tool = undefined
  const dVis = await h.runPreStep(
    { agent: emptyAgent, messages: [makeUserMsg('u1', '/alpha')], signal: makeOkSignal() },
    { kind: 'allow', messages: [] },
  )
  emit(cid, 1, 'shadow_and_order', {
    hiddenCount: dHidden.messages.length,
    orderKinds: dVis.messages.map((m: any) => m.source.kind),
  })

  const catPrev = dVis.messages.find((m: any) => m.source.kind === 'skill-catalog')
  const pubAgent = makeAgent([{ type: 'user/message', seq: 0, data: { source: catPrev.source } }], [0])
  h.shadowRef.tool = { name: 'skill' }
  const dCleared = await h.runPreStep(
    { agent: pubAgent, messages: [], signal: makeOkSignal() },
    { kind: 'allow', messages: [] },
  )
  const clr = dCleared.messages[0]
  emit(cid, 2, 'shadow_clears_published', {
    update: clr.source.update === true,
    entryCount: clr.source.entries.length,
    hasEmptyNotice: clr.content[0].text.includes('No skills are currently available through the `skill` tool.'),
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
