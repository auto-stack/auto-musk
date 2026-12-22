import type {
  CollectedOutput,
  DshEnvironment,
  DshEnvironmentKey,
  SubprocessCollect,
  SubprocessCollectedOutputs,
  SubprocessErrorCode,
  SubprocessHandle,
  SubprocessOutcome,
  SubprocessOutputMode,
  SubprocessOutputRead,
  SubprocessOutputReader,
  SubprocessSpawnSpec,
  SubprocessStdinMode,
  SubprocessStdio,
  SubprocessTerminalActivity,
  SubprocessTerminalEnvironment,
  SubprocessTerminalForeground,
  SubprocessTerminalHandle,
  SubprocessTerminalSignal,
  SubprocessTerminalSpawnSpec,
} from '@deepseek-ai/dsh-subprocess'
import SubprocessRuntime, {
  DSH_ENV_PREFIX,
  SENSITIVE_ENV_PATTERN,
  SUBPROCESS_ERROR_CODES,
  SubprocessError,
  SubprocessExecutableNotFoundError,
  scrubbedParentEnv,
  subprocessSpawnFailure,
} from '@deepseek-ai/dsh-subprocess'
import {
  SUBPROCESS_CONTROL_ENV,
  SUBPROCESS_CONTROL_FD,
  openInheritedControlChannel,
} from '@deepseek-ai/dsh-subprocess/control'

type _Assert<T, U extends T> = U

type _C0 = _Assert<'DSH_', typeof DSH_ENV_PREFIX>
type _C1 = CollectedOutput
type _C2 = DshEnvironment
type _C3 = DshEnvironmentKey
type _C4 = SubprocessCollect
type _C5 = SubprocessCollectedOutputs
type _C6 = SubprocessErrorCode
type _C7 = SubprocessHandle
type _C8 = SubprocessOutcome
type _C9 = SubprocessOutputMode
type _C10 = SubprocessOutputRead
type _C11 = SubprocessOutputReader
type _C12 = SubprocessSpawnSpec
type _C13 = SubprocessStdinMode
type _C14 = SubprocessStdio
type _C15 = SubprocessTerminalActivity
type _C16 = SubprocessTerminalEnvironment
type _C17 = SubprocessTerminalForeground
type _C18 = SubprocessTerminalHandle
type _C19 = SubprocessTerminalSignal
type _C20 = SubprocessTerminalSpawnSpec
type _C21 = typeof SubprocessRuntime
type _C22 = typeof SubprocessError
type _C23 = typeof SubprocessExecutableNotFoundError

void DSH_ENV_PREFIX
void SENSITIVE_ENV_PATTERN
void SUBPROCESS_ERROR_CODES
void scrubbedParentEnv
void subprocessSpawnFailure
void SUBPROCESS_CONTROL_ENV
void SUBPROCESS_CONTROL_FD
void openInheritedControlChannel
void (0 as unknown as _C0)
void (0 as unknown as _C1)
void (0 as unknown as _C2)
void (0 as unknown as _C3)
void (0 as unknown as _C4)
void (0 as unknown as _C5)
void (0 as unknown as _C6)
void (0 as unknown as _C7)
void (0 as unknown as _C8)
void (0 as unknown as _C9)
void (0 as unknown as _C10)
void (0 as unknown as _C11)
void (0 as unknown as _C12)
void (0 as unknown as _C13)
void (0 as unknown as _C14)
void (0 as unknown as _C15)
void (0 as unknown as _C16)
void (0 as unknown as _C17)
void (0 as unknown as _C18)
void (0 as unknown as _C19)
void (0 as unknown as _C20)
void (0 as unknown as _C21)
void (0 as unknown as _C22)
void (0 as unknown as _C23)
