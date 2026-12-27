import type {
  TurnOutlineEntry,
  TurnOutlineState,
  apply,
  inject,
  name,
} from '@deepseek-ai/dsh-session-turn-outline'

export type CheckEntry = TurnOutlineEntry
export type CheckState = TurnOutlineState
export type CheckApply = typeof apply
export type CheckInject = typeof inject
export type CheckName = typeof name
