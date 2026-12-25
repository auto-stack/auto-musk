import AuthorizationService, {
  AuthorizationDeclinedError,
  AuthorizationError,
} from './rc/packages/credentials/authorization/src/index.ts'
import type {
  AuthorizationEntry,
  AuthorizationFlow,
  AuthorizationInteraction,
  AuthorizationMethod,
  AuthorizationNotice,
  AuthorizationOutcome,
  AuthorizationPrompt,
  AuthorizationPromptOption,
  AuthorizationRequest,
  AuthorizationSession,
  AuthorizationSettlement,
  AuthorizationStatus,
} from './rc/packages/credentials/authorization/src/index.ts'

export function checkSignatures(
  flow: AuthorizationFlow,
  req: AuthorizationRequest,
  interaction: AuthorizationInteraction,
  entry: AuthorizationEntry,
  method: AuthorizationMethod,
  notice: AuthorizationNotice,
  outcome: AuthorizationOutcome,
  prompt: AuthorizationPrompt,
  option: AuthorizationPromptOption,
  session: AuthorizationSession,
  settlement: AuthorizationSettlement,
  status: AuthorizationStatus,
): void {
  const err = new AuthorizationError('msg', 'CODE')
  const decl = new AuthorizationDeclinedError()
  void [AuthorizationService, err, decl, flow, req, interaction, entry, method, notice, outcome, prompt, option, session, settlement, status]
}
