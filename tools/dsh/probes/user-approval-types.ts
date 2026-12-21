import { Context } from '@deepseek-ai/cordis'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ApprovalService, { ApprovalRequestId, APPROVAL_POLICIES, setApprovalPolicy } from '@deepseek-ai/dsh-user-approval'
import type { ApprovalOutcome } from '@deepseek-ai/dsh-user-approval'

const ctx = new Context()
const _checkId: ApprovalRequestId = ApprovalRequestId('req-1')
const _checkPolicies: readonly string[] = APPROVAL_POLICIES
const _checkOutcome: ApprovalOutcome = 'allowed-once'
const _checkSet: typeof setApprovalPolicy = setApprovalPolicy
const _checkSvc: typeof ApprovalService = ApprovalService
const _checkProj: typeof SessionProjectionRegistry = SessionProjectionRegistry
const _checkSp: typeof SystemPrompt = SystemPrompt
void ctx
void _checkId
void _checkPolicies
void _checkOutcome
void _checkSet
void _checkSvc
void _checkProj
void _checkSp
