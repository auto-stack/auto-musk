import type {
  SessionMessageProjection,
  SessionMessageProjectionContext,
  SessionSurface,
  SurfaceFoldReplacement,
  SurfaceFoldResult,
} from '@deepseek-ai/dsh-session/surface'
import {
  deriveEventMessage,
  foldSurface,
  isAppendSurfaceEvent,
  isReplacementSurfaceEvent,
  isSurfaceEligibleType,
  isSurfaceEvent,
  SurfaceManager,
  validateSessionEventData,
  validateSurfaceMetadata,
} from '@deepseek-ai/dsh-session/surface'

export type TypeProbe = {
  projCtx: SessionMessageProjectionContext
  proj: SessionMessageProjection
  rep: SurfaceFoldReplacement
  res: SurfaceFoldResult
  surf: SessionSurface
  fnElig: typeof isSurfaceEligibleType
  fnIsSurf: typeof isSurfaceEvent
  fnIsApp: typeof isAppendSurfaceEvent
  fnIsRep: typeof isReplacementSurfaceEvent
  fnDerive: typeof deriveEventMessage
  fnValData: typeof validateSessionEventData
  fnValMeta: typeof validateSurfaceMetadata
  fnFold: typeof foldSurface
  clsMgr: typeof SurfaceManager
}
