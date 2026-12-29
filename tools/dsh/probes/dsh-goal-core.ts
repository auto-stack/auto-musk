// Behavioral trace probe for PLAN-175 (`@deepseek-ai/dsh-goal` core slice).
import { GOAL_CHANGE_VERSION, GoalError, GoalId } from './rc/packages/goal/goal/src/runtime.ts'
import {
  applyGoalChange,
  applyGoalEvent,
  decodeGoalChange,
  emptyGoalFoldState,
  foldGoal,
  goalChangeRef,
} from './rc/packages/goal/goal/src/fold.ts'

function emit(caseId: string, step: number, op: string, fields: Record<string, unknown>): void {
  console.log(`TRACE|${JSON.stringify({ case: caseId, step, op, ...fields })}`)
}

function captureThrow(fn: () => unknown): { ok: boolean; name?: string; code?: string; message?: string } {
  try {
    fn()
    return { ok: true }
  } catch (err: unknown) {
    const e = err as { name?: string; code?: string; message?: string }
    return { ok: false, name: e.name, code: e.code, message: e.message }
  }
}

function case1(): void {
  const cid = 'case_1_runtime_and_decode'
  const err = new GoalError('not live', 'GOAL_AGENT_NOT_LIVE')
  emit(cid, 1, 'runtime_vocab', {
    version: GOAL_CHANGE_VERSION,
    id: GoalId('g-1'),
    errName: err.name,
    errCode: err.code,
    errMsg: err.message,
  })

  const createCh = {
    kind: 'goal/change',
    version: 1,
    operation: 'create',
    goal: { id: 'g-1', revision: 1, objective: 'ship', phase: 'active', maxGoalRounds: 3 },
    roundsStarted: 0,
    createdAt: 100,
    updatedAt: 100,
  }
  const blockCh = {
    kind: 'goal/change',
    version: 1,
    operation: 'block',
    goal: {
      id: 'g-1',
      revision: 2,
      objective: 'ship',
      phase: 'blocked',
      blockedReason: { code: 'needs-auth', message: 'sign in' },
      maxGoalRounds: 3,
    },
    roundsStarted: 0,
    createdAt: 100,
    updatedAt: 110,
  }
  const decForeign = decodeGoalChange({ kind: 'other' })
  const decCreate = decodeGoalChange(createCh)
  const decBlock = decodeGoalChange(blockCh)
  const badVer = captureThrow(() => decodeGoalChange({ kind: 'goal/change', version: 2 }))
  const badKebab = captureThrow(() => decodeGoalChange({
    ...blockCh,
    goal: { ...blockCh.goal, blockedReason: { code: 'BadCode', message: 'x' } },
  }))
  const badTime = captureThrow(() => decodeGoalChange({ ...createCh, updatedAt: 99 }))
  const badKeys = captureThrow(() => decodeGoalChange({ ...createCh, extra: 1 }))
  emit(cid, 2, 'decode_goal_change', {
    foreignUndef: decForeign === undefined,
    createRef: goalChangeRef(decCreate!),
    blockRef: goalChangeRef(decBlock!),
    badVer,
    badKebab,
    badTime,
    badKeys,
  })
  console.log(`CASE_PASS|${cid}`)
}

function case2(): void {
  const cid = 'case_2_transitions_and_rounds'
  const mkSnap = (op: string, rev: number, phase: string, obj: string, maxR: number, rnd: number, upd: number, reason?: { code: string; message: string }) => ({
    kind: 'goal/change',
    version: 1,
    operation: op,
    goal: {
      id: 'g-1',
      revision: rev,
      objective: obj,
      phase,
      maxGoalRounds: maxR,
      ...(reason !== undefined ? { blockedReason: reason } : {}),
    },
    roundsStarted: rnd,
    createdAt: 100,
    updatedAt: upd,
  })
  const st = emptyGoalFoldState()
  applyGoalChange(st, decodeGoalChange(mkSnap('create', 1, 'active', 'ship', 2, 0, 100))!)
  applyGoalChange(st, decodeGoalChange(mkSnap('edit', 2, 'active', 'ship v2', 2, 0, 105))!)
  applyGoalChange(st, decodeGoalChange(mkSnap('pause', 3, 'paused', 'ship v2', 2, 0, 110))!)
  applyGoalChange(st, decodeGoalChange(mkSnap('resume', 4, 'active', 'ship v2', 2, 0, 115))!)
  const badEdit = captureThrow(() => applyGoalChange(st, decodeGoalChange(mkSnap('edit', 5, 'paused', 'ship v2', 2, 0, 120))!))
  const badPauseDef = captureThrow(() => applyGoalChange(st, decodeGoalChange(mkSnap('pause', 5, 'paused', 'changed', 2, 0, 120))!))
  emit(cid, 1, 'snapshot_transitions', {
    rev: st.goal?.revision,
    phase: st.goal?.phase,
    objective: st.goal?.objective,
    badEdit,
    badPauseDef,
  })

  applyGoalEvent(st, {
    type: 'user/message',
    seq: 10,
    time: 120,
    data: { source: { kind: 'goal', goalId: 'g-1', revision: 4, round: 1 } },
  } as never)
  const badRound = captureThrow(() => applyGoalEvent(st, {
    type: 'user/message',
    seq: 11,
    time: 121,
    data: { source: { kind: 'goal', goalId: 'g-1', revision: 4, round: 3 } },
  } as never))
  emit(cid, 2, 'admitted_rounds', {
    roundsStarted: st.roundsStarted,
    badRound,
  })
  console.log(`CASE_PASS|${cid}`)
}

function case3(): void {
  const cid = 'case_3_clear_reuse_and_fold'
  const events = [
    {
      type: 'goal/change', seq: 1, time: 100,
      data: {
        kind: 'goal/change', version: 1, operation: 'create',
        goal: { id: 'g-1', revision: 1, objective: 'first', phase: 'active', maxGoalRounds: 2 },
        roundsStarted: 0, createdAt: 100, updatedAt: 100,
      },
    },
    { type: 'user/message', seq: 2, time: 101, data: { source: { kind: 'user' } } },
    {
      type: 'goal/change', seq: 3, time: 110,
      data: {
        kind: 'goal/change', version: 1, operation: 'complete',
        goal: { id: 'g-1', revision: 2, objective: 'first', phase: 'complete', maxGoalRounds: 2 },
        roundsStarted: 0, createdAt: 100, updatedAt: 110,
      },
    },
  ]
  const folded1 = foldGoal(events as never)
  emit(cid, 1, 'fold_complete', { folded1 })

  const clearEv = {
    type: 'goal/change', seq: 4, time: 120,
    data: {
      kind: 'goal/change', version: 1, operation: 'clear',
      cleared: { id: 'g-1', revision: 3 }, clearedAt: 120,
    },
  }
  const folded2 = foldGoal([...events, clearEv] as never)
  const reuseErr = captureThrow(() => foldGoal([
    ...events,
    clearEv,
    {
      type: 'goal/change', seq: 5, time: 130,
      data: {
        kind: 'goal/change', version: 1, operation: 'create',
        goal: { id: 'g-1', revision: 1, objective: 'dup', phase: 'active', maxGoalRounds: 2 },
        roundsStarted: 0, createdAt: 130, updatedAt: 130,
      },
    },
  ] as never))
  emit(cid, 2, 'clear_and_id_reuse_rejected', {
    hasGoal: folded2.goal !== undefined,
    roundsStarted: folded2.roundsStarted,
    lastRef: folded2.lastRef,
    reuseErr,
  })
  console.log(`CASE_PASS|${cid}`)
}

case1()
case2()
case3()
console.log('ALL_SPEC_PASS|3')
