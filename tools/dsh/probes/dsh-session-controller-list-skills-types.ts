import type {
  ApiSessionList,
  applySessionListMetadata,
  truncateUnicodeCodePoints,
} from './rc/packages/api/session-controller/src/list.ts'
import type { SessionSkillCatalog } from './rc/packages/api/session-controller/src/skill-catalog.ts'
import type { SessionListMetadata } from './rc/packages/api/session-controller/src/types.ts'

export type AssertApply = (s: SessionListMetadata) => ReturnType<typeof applySessionListMetadata>
export type AssertTruncate = ReturnType<typeof truncateUnicodeCodePoints>
export type AssertSkillList = ReturnType<SessionSkillCatalog['list']>
export type AssertListMethod = ReturnType<ApiSessionList['list']>
export type AssertSearchMethod = ReturnType<ApiSessionList['search']>
