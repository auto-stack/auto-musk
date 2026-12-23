import type {
  CodeResetFailedError,
  CodeRunFailedError,
  Config,
  PtcDispatchEventData,
  PtcDispatchLog,
  PtcDispatchStartEventData,
  ToolSdkSchema,
} from '@deepseek-ai/dsh-tool-executor-ptc'
import type { PtcDispatchEventData as ClientEventData } from '@deepseek-ai/dsh-tool-executor-ptc/client'

export function checkPtcCoreTypes(
  cfg: Config,
  start: PtcDispatchStartEventData,
  ev: PtcDispatchEventData,
  log: PtcDispatchLog,
  sdk: ToolSdkSchema,
  runErr: CodeRunFailedError,
  resetErr: CodeResetFailedError,
) {
  const same: ClientEventData = ev
  // @ts-expect-error maxSubCallsPerMinute must be a number
  const badCfg: Config = { maxSubCallsPerMinute: '10', maxParallelSubCalls: 2 }
  // @ts-expect-error ToolSdkSchema requires output JsonSchemaNode
  const badSdk: ToolSdkSchema = { name: 'a', description: 'b', parameters: { type: 'object' } }
  // @ts-expect-error CodeRunFailedError.code is 'CODE_RUN_FAILED'
  const badCode: 'WRONG' = runErr.code
  return { cfg, start, same, log, sdk, runErr, resetErr, badCfg, badSdk, badCode }
}
