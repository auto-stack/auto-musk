import type {} from './rc/packages/subagent/subagent/src/projection-types.ts'
import type {
  ApiSessionAgentController,
  apiSessionSubagentOwnershipError,
  hasApiSessionSubagentOwner,
} from './rc/packages/api/session-controller/src/agent.ts'
import type {
  SessionCommandController,
  hasPromptContent,
} from './rc/packages/api/session-controller/src/commands.ts'

export type AssertSubOwner = ReturnType<typeof hasApiSessionSubagentOwner>
export type AssertSubErr = ReturnType<typeof apiSessionSubagentOwnershipError>
export type AssertResolve = ReturnType<ApiSessionAgentController['resolveAgent']>
export type AssertHasPrompt = ReturnType<typeof hasPromptContent>
export type AssertCreate = ReturnType<SessionCommandController['create']>
export type AssertFork = ReturnType<SessionCommandController['fork']>
export type AssertPrompt = ReturnType<SessionCommandController['prompt']>
export type AssertCancel = ReturnType<SessionCommandController['cancel']>
