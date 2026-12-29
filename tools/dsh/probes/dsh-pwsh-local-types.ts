// Type-check probe for PLAN-166 (`@deepseek-ai/dsh-pwsh-local`).
import PwshLocalExecutor, {
  ENCODING_PREAMBLE,
  ENV_OVERRIDES,
  assertServiceablePwshConfig,
  candidatePwshPaths,
  resolvePwshPath,
  type Config,
} from '@deepseek-ai/dsh-pwsh-local'

export type CheckPwshLocalTypes = [
  Config,
  typeof PwshLocalExecutor,
  typeof ENV_OVERRIDES,
  typeof ENCODING_PREAMBLE,
  typeof assertServiceablePwshConfig,
  typeof candidatePwshPaths,
  typeof resolvePwshPath,
]
