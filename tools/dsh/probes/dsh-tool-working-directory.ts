import { Context } from './rc/vendor/cordis/src/index.ts'
import * as ToolWd from './rc/packages/session/tool-working-directory/src/index.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

async function makeHarness() {
  const ctx = new Context() as any
  const slot: { tool: any } = { tool: undefined }
  const events: string[] = []
  const calls: any[] = []
  ctx.provide('tools', {
    register(def: any) {
      slot.tool = def
      return () => { events.push('unregistered') }
    },
  })
  ctx.provide('workingDirectory', {
    async ensure(agent: any) {
      calls.push({ op: 'ensure', agentId: agent.id })
      return '/work/initial'
    },
    async set(agent: any, cd: string) {
      calls.push({ op: 'set', agentId: agent.id, cd })
      return '/work/sub'
    },
  })
  const fiber = ctx.plugin({
    name: ToolWd.name,
    inject: ToolWd.inject,
    apply: ToolWd.apply,
  })
  await fiber.await()
  return { ctx, slot, events, calls, fiber }
}

function makeExec(withAgent: boolean): any {
  const ex: any = { signal: new AbortController().signal }
  if (withAgent) ex.agent = { id: 'agent-1' }
  return ex
}

async function case1(): Promise<void> {
  const id = 'case_1_metadata_and_tool_schema'
  const h = await makeHarness()
  const tool = h.slot.tool
  emit(id, 1, 'metadata', {
    plugin_name: ToolWd.name,
    inject: ToolWd.inject,
    tool_name: tool?.name,
    registered: tool !== undefined && tool !== null,
  })
  emit(id, 2, 'schema_and_render', {
    parameters: tool ? tool.parameters : null,
    rendered: tool ? tool.output.render({}, { cwd: '/demo' }) : null,
  })
  await h.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case2(): Promise<void> {
  const id = 'case_2_ensure_and_set_paths'
  const h = await makeHarness()
  const tool = h.slot.tool
  const r1 = tool ? await tool.execute({}, makeExec(true)) : null
  const r2 = tool ? await tool.execute({ cd: 'sub' }, makeExec(true)) : null
  emit(id, 1, 'results', { ensure_result: r1, set_result: r2 })
  emit(id, 2, 'calls', { calls: h.calls })
  await h.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case3(): Promise<void> {
  const id = 'case_3_missing_agent_and_empty_cd_errors'
  const h = await makeHarness()
  const tool = h.slot.tool
  let e1Name = ''
  let e1Msg = ''
  let e2Name = ''
  let e2Msg = ''
  if (tool) {
    try {
      await tool.execute({}, makeExec(false))
    } catch (e: any) {
      e1Name = e.name
      e1Msg = e.message
    }
    try {
      await tool.execute({ cd: '' }, makeExec(true))
    } catch (e: any) {
      e2Name = e.name
      e2Msg = e.message
    }
  }
  emit(id, 1, 'missing_agent', { name: e1Name, message: e1Msg })
  emit(id, 2, 'empty_cd', { name: e2Name, message: e2Msg })
  await h.fiber.dispose()
  console.log(`CASE_PASS|${id}`)
}

async function case4(): Promise<void> {
  const id = 'case_4_dispose_unregisters_tool'
  const h = await makeHarness()
  emit(id, 1, 'before_dispose', {
    before_events: h.events.length,
    has_tool: h.slot.tool !== undefined && h.slot.tool !== null,
  })
  await h.fiber.dispose()
  emit(id, 2, 'after_dispose', { after_events: h.events })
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
