import SandboxPolicyService, { SANDBOX_MODES, setSandboxMode } from '@deepseek-ai/dsh-sandbox-policy'
import type { Config, SandboxPolicyRequest } from '@deepseek-ai/dsh-sandbox-policy'

export type _CheckSandboxPolicy = {
  svc: SandboxPolicyService
  cfg: Config
  req: SandboxPolicyRequest
}

export const _checkFns = {
  SandboxPolicyService,
  SANDBOX_MODES,
  setSandboxMode,
}
