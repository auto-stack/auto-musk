// Differential probe for PLAN-268 (`@deepseek-ai/dsh-tool-goal`).
import { name, inject, apply } from './rc/packages/goal/tool-goal/src/index.ts'
import { renderWrapupContext } from './rc/packages/goal/tool-goal/src/wrapup.ts'

function makeHarness(source: Record<string, unknown>) {
  let section: any = undefined
  const tools = new Map<string, any>()
  const deferred: any[] = []
  let goal: any = undefined
  const events = [{ type: 'turn/start' }, { type: 'user/message', data: { source } }]
  const agent = {
    id: 'a1',
    status: 'running',
    session: { header: { origin: 'root' }, snapshotEvents: () => events },
  }
  const ctx = {
    systemPrompt: {
      getSectionOrder: () => 100,
      section(s: any) { section = s; return () => {} },
    },
    tools: {
      register(t: any) { tools.set(t.name, t); return () => {} },
    },
    agents: {
      get: () => agent,
      currentInitiator: () => agent,
      turnBoundaryOf: () => ({ openTurnStartSeq: 0 }),
    },
    goals: {
      get: () => goal,
      create: (_a: any, req: any) => {
        goal = {
          id: 'g1',
          revision: 1,
          objective: req.objective,
          phase: 'active',
          roundsStarted: 0,
          maxGoalRounds: req.maxGoalRounds ?? 5,
          activation: 'armed',
        }
        return goal
      },
      complete: () => {
        goal = { ...goal, phase: 'complete', activation: 'disarmed' }
        return goal
      },
    },
  }
  const exec = { agent, deferContext: (m: any) => deferred.push(m) }
  return {
    ctx,
    tools,
    exec,
    deferred,
    setGoal: (g: any) => { goal = g },
    getSection: () => section,
  }
}

function case1() {
  const wOk = renderWrapupContext('Ship v1') as { type: string; text: string }[]
  const wBlk = renderWrapupContext('Ship v1', 'missing key') as { type: string; text: string }[]
  const h = makeHarness({ kind: 'user' })
  apply(h.ctx as never, { blockedAfterConsecutiveRounds: 4 })
  console.log(`TRACE|${JSON.stringify({
    case: 'case_1_wrapup_and_metadata',
    step: 1,
    op: 'wrapup_and_metadata',
    pluginName: name,
    inject,
    guidance: h.getSection().text,
    wrapComplete: wOk[0].text,
    wrapBlocked: wBlk[0].text,
  })}`)
  console.log('CASE_PASS|case_1_wrapup_and_metadata')
}

async function case2() {
  const h = makeHarness({ kind: 'user' })
  apply(h.ctx as never, {})
  const empty = await h.tools.get('get_goal').execute({}, h.exec)
  const created = await h.tools.get('create_goal').execute({ objective: 'Ship tool-goal', max_goal_rounds: 6 }, h.exec)
  const got = await h.tools.get('get_goal').execute({}, h.exec)
  console.log(`TRACE|${JSON.stringify({
    case: 'case_2_create_and_get_goal',
    step: 1,
    op: 'create_and_get_goal',
    empty,
    created,
    got,
  })}`)
  console.log('CASE_PASS|case_2_create_and_get_goal')
}

async function case3() {
  const h = makeHarness({ kind: 'goal', goalId: 'g1', revision: 1, round: 2 })
  h.setGoal({
    id: 'g1',
    revision: 1,
    objective: 'Verify threshold',
    phase: 'active',
    roundsStarted: 2,
    maxGoalRounds: 5,
    activation: 'armed',
  })
  apply(h.ctx as never, { blockedAfterConsecutiveRounds: 3 })
  let blockedCode = ''
  try {
    await h.tools.get('update_goal').execute({ goal_id: 'g1', revision: 1, action: 'blocked', blocked_reason: 'stuck' }, h.exec)
  } catch (e: any) {
    blockedCode = e.code
  }
  const done = await h.tools.get('update_goal').execute({ goal_id: 'g1', revision: 1, action: 'complete' }, h.exec)
  console.log(`TRACE|${JSON.stringify({
    case: 'case_3_goal_round_complete_and_threshold',
    step: 1,
    op: 'goal_round_complete_and_threshold',
    blockedCode,
    donePhase: done.goal.phase,
    deferredCount: h.deferred.length,
  })}`)
  console.log('CASE_PASS|case_3_goal_round_complete_and_threshold')
}

case1()
await case2()
await case3()
console.log('ALL_SPEC_PASS|3')
