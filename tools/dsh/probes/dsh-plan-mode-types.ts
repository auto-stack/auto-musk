// Type-check probe for PLAN-164 (`@deepseek-ai/dsh-plan-mode` types re-exports).
import type { PlanModeConfig, PlanProjection, PlanUnitState } from '@deepseek-ai/dsh-plan-mode'

export type CheckPlanModeTypes = [
  PlanModeConfig,
  PlanProjection,
  PlanUnitState,
]
