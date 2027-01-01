// Strict TypeScript type-surface probe for `@deepseek-ai/dsh-api-session-controller` Batch 8 (PLAN-228, 40/40 closure).
import type {} from './rc/packages/subagent/subagent/src/projection-types.ts'
import type {
  Config,
  SessionControllerInternals,
} from './rc/packages/api/session-controller/src/index.ts'
import {
  ApiSessionNotFound,
  SessionController,
  SessionFileReferences,
  SessionSkillCatalog,
} from './rc/packages/api/session-controller/src/index.ts'

export type AssertCfg = Config
export type AssertInternals = SessionControllerInternals
export type AssertCtor = typeof SessionController
export type AssertNotFound = typeof ApiSessionNotFound
export type AssertFileRefs = typeof SessionFileReferences
export type AssertSkillCat = typeof SessionSkillCatalog
export type AssertList = ReturnType<SessionController['list']>
export type AssertSearch = ReturnType<SessionController['search']>
export type AssertPrompt = ReturnType<SessionController['prompt']>
export type AssertFork = ReturnType<SessionController['fork']>
export type AssertOpen = ReturnType<SessionController['openWorkspacePath']>
export type AssertApps = ReturnType<SessionController['workspacePathApplications']>
export type AssertDesktop = ReturnType<SessionController['workspaceDesktop']>
export type AssertControl = ReturnType<SessionController['control']>
