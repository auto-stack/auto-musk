import type {
  CollectedOutput,
  DshEnvironment,
  DshEnvironmentKey,
  ParsedExitStatus,
  ShellExecRequest,
  ShellExecSpec,
  ShellExecution,
  ShellExpiryPolicy,
  ShellProcess,
  ShellProcessRead,
  ShellProcessStatus,
  ShellRunResult,
  ShellSandboxInfo,
} from '@deepseek-ai/dsh-shell'
import ShellExecutor, { DSH_ENV_PREFIX, parseExitStatus } from '@deepseek-ai/dsh-shell'

type _Assert<T, U extends T> = U

type _C0 = _Assert<'DSH_', typeof DSH_ENV_PREFIX>
type _C1 = CollectedOutput
type _C2 = DshEnvironment
type _C3 = DshEnvironmentKey
type _C4 = ParsedExitStatus
type _C5 = ShellExecRequest
type _C6 = ShellExecSpec
type _C7 = ShellExecution
type _C8 = ShellExpiryPolicy
type _C9 = ShellProcess
type _C10 = ShellProcessRead
type _C11 = ShellProcessStatus
type _C12 = ShellRunResult
type _C13 = ShellSandboxInfo
type _C14 = typeof ShellExecutor

void DSH_ENV_PREFIX
void parseExitStatus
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
