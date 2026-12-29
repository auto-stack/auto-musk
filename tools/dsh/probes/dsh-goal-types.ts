import type {
  Config,
  CreateGoalRequest,
  CreateGoalResult,
  EditGoalRequest,
  GoalActivation,
  GoalBlockReason,
  GoalChangeMeta,
  GoalChanged,
  GoalPhase,
  GoalProjection,
  GoalProjectionState,
  GoalRef,
  GoalService,
  GoalSnapshot,
  GoalView,
  ResolvedConfig,
} from '@deepseek-ai/dsh-goal'
import {
  GOAL_CHANGE_VERSION,
  GoalError,
  GoalId as GoalIdFn,
  applyGoalProjection,
  decodeGoalChange,
  foldGoal,
  goalChangeRef,
  goalProjectionDefinition,
} from '@deepseek-ai/dsh-goal'
import type {} from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-session-projection'

export const _ver: number = GOAL_CHANGE_VERSION
export const _defKey: string = goalProjectionDefinition.key
export type _Check = [
  Config,
  ResolvedConfig,
  GoalService,
  ReturnType<typeof GoalIdFn>,
  GoalRef,
  CreateGoalRequest,
  CreateGoalResult,
  EditGoalRequest,
  GoalActivation,
  GoalBlockReason,
  GoalChangeMeta,
  GoalChanged,
  GoalPhase,
  GoalProjection,
  GoalProjectionState,
  GoalSnapshot,
  GoalView,
]
export const _fns = [GoalError, applyGoalProjection, decodeGoalChange, foldGoal, goalChangeRef]
