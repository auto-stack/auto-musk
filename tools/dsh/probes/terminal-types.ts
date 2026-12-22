import type {
  TerminalBackend,
  TerminalBackendSession,
  TerminalBackendSpawnSpec,
  TerminalErrorCode,
  TerminalReadRequest,
  TerminalReadResult,
  TerminalSendOperation,
  TerminalSendRead,
  TerminalSendRequest,
  TerminalSendResult,
  TerminalSessionId as TerminalSessionIdType,
  TerminalSessionSnapshot,
  TerminalSessionStatus,
  TerminalSignal,
  TerminalSignalResult,
  TerminalSpawnRequest,
  TerminalSpawnResult,
  TerminalWaitReason,
} from '@deepseek-ai/dsh-terminal'
import TerminalDefault, {
  TerminalBackendCleanupError,
  TerminalError,
  TerminalSessionId,
  TerminalSessionService,
} from '@deepseek-ai/dsh-terminal'

type _T = [
  TerminalBackend, TerminalBackendSession, TerminalBackendSpawnSpec, TerminalErrorCode,
  TerminalReadRequest, TerminalReadResult, TerminalSendOperation, TerminalSendRead,
  TerminalSendRequest, TerminalSendResult, TerminalSessionIdType, TerminalSessionSnapshot,
  TerminalSessionStatus, TerminalSignal, TerminalSignalResult, TerminalSpawnRequest,
  TerminalSpawnResult, TerminalWaitReason, typeof TerminalSessionService,
]
void TerminalBackendCleanupError
void TerminalError
void TerminalSessionId
void TerminalDefault
void (0 as unknown as _T)
