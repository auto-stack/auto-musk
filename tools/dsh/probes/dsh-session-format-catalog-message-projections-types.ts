import type { SessionMessageProjection } from '@deepseek-ai/dsh-session/surface'
import { currentSessionMessageProjections } from '@deepseek-ai/dsh-session-format-catalog/message-projections'

const _check: readonly SessionMessageProjection[] = currentSessionMessageProjections

export type CheckSessionFormatCatalogMessageProjections = {
  projections: typeof _check
}
