import type {
  Config,
  LocalJobRegistry,
  TASK_WAIT_TIMEOUT,
} from '@deepseek-ai/dsh-jobs-local'

export type CheckRegistry = LocalJobRegistry
export type CheckConfig = Config
export type CheckTimeoutCode = typeof TASK_WAIT_TIMEOUT
