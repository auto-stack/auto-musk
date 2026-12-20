import {
  ESCALATION_TARGETS,
  SANDBOX_ESCALATION_ERROR_CODES,
  SANDBOX_PREPARATION_ERROR_CODES,
  SANDBOX_UNAVAILABLE,
  SandboxEscalationError,
  SandboxInvalidRootError,
  SandboxPreparationError,
  SandboxProvider,
  SandboxUnavailableError,
  WIDER_MODES,
  approveEscalation,
  canonicalPath,
  classifyRunnerFailure,
  escalationHintMarker,
  isRunnerSpawnFailure,
  matchesSignature,
  sandboxDenialMarker,
  sandboxPermissionsDescription,
  validateEscalationArgs,
  workspaceWritableRoots,
  writableRoots,
} from '@deepseek-ai/dsh-sandbox'
import type { ConfinedArgv, SandboxPolicy } from '@deepseek-ai/dsh-sandbox'

export type _CheckSandbox = {
  unavail: SandboxUnavailableError
  prep: SandboxPreparationError
  invalidRoot: SandboxInvalidRootError
  esc: SandboxEscalationError
  provider: SandboxProvider
  policy: SandboxPolicy
  confined: ConfinedArgv
}

export const _checkFns = {
  ESCALATION_TARGETS,
  SANDBOX_ESCALATION_ERROR_CODES,
  SANDBOX_PREPARATION_ERROR_CODES,
  SANDBOX_UNAVAILABLE,
  WIDER_MODES,
  approveEscalation,
  canonicalPath,
  classifyRunnerFailure,
  escalationHintMarker,
  isRunnerSpawnFailure,
  matchesSignature,
  sandboxDenialMarker,
  sandboxPermissionsDescription,
  validateEscalationArgs,
  workspaceWritableRoots,
  writableRoots,
}
