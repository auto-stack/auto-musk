import type {
  FsObservationActor,
  apply,
  name,
} from '@deepseek-ai/dsh-fs-observation-policy'

export type CheckActor = FsObservationActor
export type CheckApply = typeof apply
export type CheckName = typeof name
