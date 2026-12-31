// Type probe for PLAN-257 (`@deepseek-ai/dsh-subprocess-local` Slice 2/2).
import { parseProcStat } from './rc/packages/subprocess/subprocess-local/src/process-inspector.ts'
import { validateSubprocessSpec } from './rc/packages/subprocess/subprocess-local/src/spawn.ts'
import { parseRunnerTargetArgv, resolveWindowsExecutable, SUBPROCESS_RUNNER_ENV } from './rc/packages/subprocess/subprocess-local/src/runner-launch.ts'
import { LinuxScopeNotStartedError } from './rc/packages/subprocess/subprocess-local/src/linux-scope.ts'
import { LocalSubprocessRuntime } from './rc/packages/subprocess/subprocess-local/src/index.ts'

export const _stat: unknown = parseProcStat('1 (init) S 0 1 1 0 -1 0 0 0 0 0 0 0 0 0 20 0 1 0 1 0 0')
export const _validate = validateSubprocessSpec
export const _argv = parseRunnerTargetArgv(['--', 'a'])
export const _res = resolveWindowsExecutable('a', 'C:\\', {}, () => false, {})
export const _env: string = SUBPROCESS_RUNNER_ENV
export const _err = new LinuxScopeNotStartedError('x')
export const _rt = LocalSubprocessRuntime
