// Strict TypeScript type-surface probe for `@deepseek-ai/dsh-api-remotes` Host BFF (PLAN-229).
import type { ApiRemoteForwardedEvent } from './rc/packages/api/remotes/src/types.ts'
import { API_REMOTE_FORWARDED_EVENTS } from './rc/packages/api/remotes/src/remote-events.ts'
import { apply, inject } from './rc/packages/api/remotes/src/index.ts'

export type AssertEvent = ApiRemoteForwardedEvent
export type AssertEvents = typeof API_REMOTE_FORWARDED_EVENTS
export type AssertInject = typeof inject
export type AssertApply = typeof apply
