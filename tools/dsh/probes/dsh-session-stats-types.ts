import type {
  SessionStatsProjection,
  apply,
  inject,
  name,
} from '@deepseek-ai/dsh-session-stats'

export type CheckProjection = SessionStatsProjection
export type CheckApply = typeof apply
export type CheckInject = typeof inject
export type CheckName = typeof name
