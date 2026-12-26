import { Context } from './rc/vendor/cordis/src/index.ts'
import * as AskUser from './rc/packages/interaction/tool-ask-user/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function makeStubAnswer() {
  return { answers: [{ id: 'q1', selected: ['Option A'], custom: 'note' }] }
}

async function makeHarness(cfg: any, pendingMode: boolean) {
  const ctx = new Context() as any
  const slot: { tool: any } = { tool: undefined }
  const calls: any[] = []
  ctx.provide('tools', {
    register(def: any) {
      slot.tool = def
      return () => {}
    },
  })
  ctx.provide('userQuestions', {
    async ask(req: any) {
      const rec: any = { method: 'ask', questions: req.questions, hasAgent: req.agent !== undefined }
      if (req.wait !== undefined) rec.wait = req.wait
      calls.push(rec)
      return makeStubAnswer()
    },
    async askTimed(req: any, callId: string, ms: number) {
      calls.push({ method: 'askTimed', callId, ms, questions: req.questions })
      if (pendingMode) return { pending: true, callId }
      return makeStubAnswer()
    },
  })
  const fiber = ctx.plugin(AskUser, cfg)
  await fiber.await()
  return { ctx, slot, calls, fiber }
}

function makeQ(id: string, multi: boolean, withHeader: boolean): any {
  const q: any = { id, question: 'Pick one?', options: [{ label: 'Option A' }] }
  if (withHeader) q.header = 'Confirm'
  if (multi) q.multi_select = true
  return q
}

function makeExec(callId: string, withAgent: boolean): any {
  const ex: any = { callId, signal: new AbortController().signal }
  if (withAgent) ex.agent = { id: 'agent-1' }
  return ex
}

async function case1(): Promise<void> {
  const id = 'case_1_metadata_config_and_legacy_schema'
  const def = AskUser.Config({})
  const std = (AskUser.Config as any)['~standard']
  emit(id, 1, 'metadata_and_config', {
    name: AskUser.name,
    inject: AskUser.inject,
    defaults: def,
    neg_ok: !std.validate({ timeout: -1 }).issues,
    min_ok: !std.validate({ timeout: 1 }).issues,
    max_ok: !std.validate({ timeout: 2147483 }).issues,
    zero_bad: Boolean(std.validate({ timeout: 0 }).issues),
    float_bad: Boolean(std.validate({ timeout: 1.5 }).issues),
  })
  const h = await makeHarness(undefined, false)
  const tool = h.slot.tool
  emit(id, 2, 'legacy_schema', {
    has_timeout: tool ? tool.parameters?.properties?.timeout !== undefined : false,
    rendered: tool ? tool.output.render({}, makeStubAnswer()) : null,
  })
  await h.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_legacy_execute_and_dispose'
  const h = await makeHarness(undefined, false)
  const tool = h.slot.tool
  const res = tool ? await tool.execute({ questions: [makeQ('q1', true, true)] }, makeExec('c1', true)) : null
  emit(id, 1, 'legacy_execute', { res, calls: h.calls })
  await h.fiber.dispose()
  emit(id, 2, 'after_dispose', { disposed: true })
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_timed_schema_answer_and_pending'
  const cfg = { mode: 'timed', timeout: 45 }
  const h1 = await makeHarness(cfg, false)
  const t1 = h1.slot.tool
  const toDesc = t1?.parameters?.properties?.timeout?.description ?? ''
  const r1 = t1 ? await t1.execute({ questions: [makeQ('q1', false, false)] }, makeExec('call-ans', true)) : null
  emit(id, 1, 'timed_answered', { to_desc: toDesc, res: r1, calls: h1.calls })
  await h1.fiber.dispose()

  const h2 = await makeHarness(cfg, true)
  const t2 = h2.slot.tool
  const r2 = t2 ? await t2.execute({ questions: [makeQ('q1', false, false)] }, makeExec('call-pend', true)) : null
  emit(id, 2, 'timed_pending', { res: r2 })
  await h2.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_timed_indefinite_and_validation_errors'
  const h = await makeHarness({ mode: 'timed', timeout: -1 }, false)
  const t = h.slot.tool
  let rIndef: any = null
  let errNoAgent = ''
  let errDup = ''
  let errBadTo = ''
  if (t) {
    rIndef = await t.execute({ questions: [makeQ('q1', false, false)] }, makeExec('call-indef', true))
    try { await t.execute({ questions: [makeQ('q1', false, false)], timeout: 10 }, makeExec('call-na', false)) } catch (e: any) { errNoAgent = e.message }
    try { await t.execute({ questions: [makeQ('q1', false, false), makeQ('q1', false, false)], timeout: 10 }, makeExec('call-dup', true)) } catch (e: any) { errDup = e.message }
    try { await t.execute({ questions: [makeQ('q1', false, false)], timeout: 0 }, makeExec('call-bt', true)) } catch (e: any) { errBadTo = e.message }
  }
  emit(id, 1, 'indefinite', { indef_res: rIndef, calls: h.calls })
  emit(id, 2, 'validation_errors', { err_no_agent: errNoAgent, err_dup: errDup, err_bad_to: errBadTo })
  await h.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function main(): Promise<void> {
  await case1()
  await case2()
  await case3()
  await case4()
  console.log('ALL_SPEC_PASS|4')
}

void main()
