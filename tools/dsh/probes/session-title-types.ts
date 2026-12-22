import type {
  Config,
  SessionTitleAutomaticMode,
  SessionTitleEventData,
  SessionTitleModelIdentity,
  SessionTitleProvider,
  SessionTitleProviderRequest,
  SessionTitleProviderResult,
  SessionTitleSnapshot,
  SessionTitleSource,
  SessionTitleUserMessage,
  TitleProjection,
} from '@deepseek-ai/dsh-session-title'
import {
  SessionTitleInvalidError,
  SessionTitleProviderId,
  SessionTitleService,
  fallbackSessionTitle,
  foldSessionTitle,
  normalizeSessionTitle,
  titleProjectionDefinition,
  truncateTitleUtf8,
} from '@deepseek-ai/dsh-session-title'

const _typeCheck = (
  a: Config,
  b: SessionTitleAutomaticMode,
  c: SessionTitleEventData,
  d: SessionTitleModelIdentity,
  e: SessionTitleProvider,
  f: SessionTitleProviderRequest,
  g: SessionTitleProviderResult,
  h: SessionTitleSnapshot,
  i: SessionTitleSource,
  j: SessionTitleUserMessage,
  k: TitleProjection,
) => ({ a, b, c, d, e, f, g, h, i, j, k })

export const _checkSessionTitleTypes = {
  _typeCheck,
  SessionTitleInvalidError,
  SessionTitleProviderId,
  SessionTitleService,
  fallbackSessionTitle,
  foldSessionTitle,
  normalizeSessionTitle,
  titleProjectionDefinition,
  truncateTitleUtf8,
}
