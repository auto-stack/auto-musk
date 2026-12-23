import type { Context } from '@deepseek-ai/cordis'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import { PtcCalls } from './rc/packages/core/tool-executor-ptc/src/ptc-calls.ts'
import {
  RUN_CODE_NAME,
  createRunCodeTool,
  requirePtcRuntime,
  type PtcSdkLanguage,
} from './rc/packages/core/tool-executor-ptc/src/ptc.ts'
import {
  Config,
  CodeResetFailedError,
  CodeRunFailedError,
  PtcExecutor,
  apply,
  inject,
  name,
} from './rc/packages/core/tool-executor-ptc/src/index.ts'

export type ProbeLang = PtcSdkLanguage
export type ProbeName = typeof name
export type ProbeInject = typeof inject
export type ProbeApply = typeof apply
export type ProbeExec = PtcExecutor
export type ProbeCalls = PtcCalls
export type ProbeRunCode = typeof RUN_CODE_NAME
export type ProbeRequire = typeof requirePtcRuntime
export type ProbeCreateRunCode = typeof createRunCodeTool
export type ProbeConfig = typeof Config
export type ProbeRunErr = CodeRunFailedError
export type ProbeResetErr = CodeResetFailedError

export function typeCheck(ctx: Context, tools: ToolDefinition[]): void {
  const exec = new PtcExecutor(ctx, {})
  void exec.describe(tools)
}
