// Differential probe for PLAN-266 (`@deepseek-ai/dsh-goal-round-driver`).
import { FiberState } from '@deepseek-ai/cordis'
import { name, inject, renderGoalRoundPrompt, apply } from './rc/packages/goal/goal-round-driver/src/index.ts'

async function flushMicrotasks(turns = 10): Promise<void> {
  for (let i = 0; i < turns; i++) await Promise.resolve()
}

function makeHarness(goal: Record<string, unknown>) {
  const handlers = new Map<string, (...args: any[]) => any>()
  const queued: any[] = []
  let disarmed = 0
  let paused = 0
  let flushed = 0
  let blockedCode = ''
  const agent = {
    id: 'a1',
    status: 'idle',
    session: { id: 'a1' },
    inbox: { nextStep: [], nextTurn: [], remove() {}, prepend() {} },
    followup(msg: any) { queued.push(msg) },
    cancel() {},
    whenIdle: async () => {},
  }
  const ctx = {
    fiber: { state: FiberState.ACTIVE },
    logger: { warn() {} },
    agents: {
      get: (id: string) => (id === 'a1' ? agent : undefined),
      list: () => [agent],
      currentInitiator: () => undefined,
      withoutInitiator: (fn: () => any) => fn(),
    },
    goals: {
      get: () => goal,
      disarm() { disarmed++; goal.activation = 'disarmed' },
      block(_a: any, _r: any, reason: any) { blockedCode = reason.code; goal.phase = 'blocked' },
      pause() { paused++ },
    },
    sessions: { flush: async () => { flushed++ } },
    get: () => undefined,
    on(event: string, cb: (...args: any[]) => any) { handlers.set(event, cb) },
    effect(fn: any) { const gen = fn(); gen.next() },
  }
  return { ctx, agent, handlers, queued, state: () => ({ disarmed, paused, flushed, blockedCode }) }
}

function case1() {
  const blocks = renderGoalRoundPrompt({ objective: 'Ship "goal" driver', maxGoalRounds: 5 } as never, 2)
  const b0 = blocks[0] as { type: string; text: string }
  console.log(`TRACE|${JSON.stringify({
    case: 'case_1_prompt_and_metadata',
    step: 1,
    op: 'prompt_and_metadata',
    name,
    inject,
    blockType: b0.type,
    text: b0.text,
  })}`)
  console.log('CASE_PASS|case_1_prompt_and_metadata')
}

async function case2() {
  const goal: Record<string, unknown> = {
    id: 'g1',
    revision: 1,
    objective: 'Finish tests',
    phase: 'active',
    activation: 'armed',
    roundsStarted: 1,
    maxGoalRounds: 3,
  }
  const h = makeHarness(goal)
  apply(h.ctx as never)
  const disarmedOnLoad = h.state().disarmed

  goal.activation = 'armed'
  h.handlers.get('goal/changed')?.({ agent: h.agent, change: { operation: 'resume' } })
  await flushMicrotasks()

  console.log(`TRACE|${JSON.stringify({
    case: 'case_2_apply_disarm_and_queue_round',
    step: 1,
    op: 'apply_disarm_and_queue_round',
    disarmedOnLoad,
    flushed: h.state().flushed,
    queuedCount: h.queued.length,
    queuedRound: h.queued.length > 0 ? h.queued[0].source.round : 0,
  })}`)
  console.log('CASE_PASS|case_2_apply_disarm_and_queue_round')
}

async function case3() {
  const goal: Record<string, unknown> = {
    id: 'g2',
    revision: 2,
    objective: 'Limit check',
    phase: 'active',
    activation: 'disarmed',
    roundsStarted: 3,
    maxGoalRounds: 3,
  }
  const h = makeHarness(goal)
  apply(h.ctx as never)
  goal.activation = 'armed'
  h.handlers.get('agent/status')?.({ agent: h.agent, status: 'idle' })
  await flushMicrotasks()

  console.log(`TRACE|${JSON.stringify({
    case: 'case_3_round_limit_blocks',
    step: 1,
    op: 'round_limit_blocks',
    blockedCode: h.state().blockedCode,
    goalPhase: goal.phase,
    queuedCount: h.queued.length,
  })}`)
  console.log('CASE_PASS|case_3_round_limit_blocks')
}

case1()
await case2()
await case3()
console.log('ALL_SPEC_PASS|3')
