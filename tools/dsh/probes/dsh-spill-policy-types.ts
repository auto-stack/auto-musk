import type {
  Config,
  SpillPolicyExec,
  apply,
  inject,
  name,
} from '@deepseek-ai/dsh-spill-policy'

export type CheckConfig = Config
export type CheckExec = SpillPolicyExec
export type CheckApply = typeof apply
export type CheckInject = typeof inject
export type CheckName = typeof name
