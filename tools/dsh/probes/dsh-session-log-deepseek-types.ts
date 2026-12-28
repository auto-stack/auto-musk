// Type-check probe for PLAN-163 (`@deepseek-ai/dsh-session-log-deepseek/types`).
import type {
  DeepSeekSessionLogExtension,
  DeepSeekSessionLogWireEvent,
  DeepSeekSessionLogWireHeader,
  DeepSeekSessionLogWireSurfaceOp,
  SessionLogUploadExclusion,
  SessionLogUploadRequest,
} from '@deepseek-ai/dsh-session-log-deepseek'

export type CheckSldTypes = [
  SessionLogUploadRequest,
  SessionLogUploadExclusion,
  DeepSeekSessionLogWireHeader,
  DeepSeekSessionLogWireSurfaceOp,
  DeepSeekSessionLogWireEvent,
  DeepSeekSessionLogExtension,
]
