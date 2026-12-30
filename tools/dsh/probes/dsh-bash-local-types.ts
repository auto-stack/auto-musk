// Type-check probe for PLAN-183 (`@deepseek-ai/dsh-bash-local`).
import LocalBashExecutor, {
  ENV_OVERRIDES,
  assertServiceableBashConfig,
  type Config,
} from '@deepseek-ai/dsh-bash-local'

export type CheckBashLocalTypes = [
  Config,
  typeof LocalBashExecutor,
  typeof ENV_OVERRIDES,
  typeof assertServiceableBashConfig,
]
