// Static type probe for PLAN-175 (`@deepseek-ai/dsh-goal` core slice).
import type { GoalId as GoalIdT, GoalRef, GoalSnapshot } from './rc/packages/goal/goal/src/types.ts'
import type { GoalChangeMeta, FoldedGoal } from './rc/packages/goal/goal/src/domain.ts'
import type { GoalView } from './rc/packages/goal/goal/src/client.ts'
import { GOAL_CHANGE_VERSION, GoalError, GoalId } from './rc/packages/goal/goal/src/runtime.ts'
import {
  applyGoalChange,
  applyGoalEvent,
  decodeGoalChange,
  emptyGoalFoldState,
  foldGoal,
  goalChangeRef,
} from './rc/packages/goal/goal/src/fold.ts'

export function checkTypes(ref: GoalRef, snap: GoalSnapshot, view: GoalView, ch: GoalChangeMeta, fg: FoldedGoal) {
  const id: GoalIdT = GoalId('g-1')
  const err = new GoalError('bad', 'GOAL_NOT_FOUND')
  const st = emptyGoalFoldState()
  const dec = decodeGoalChange(ch)
  const r = goalChangeRef(ch)
  return {
    GOAL_CHANGE_VERSION,
    id,
    err,
    st,
    dec,
    r,
    ref,
    snap,
    view,
    fg,
    applyGoalChange,
    applyGoalEvent,
    foldGoal,
  }
}
