import type {
  AdapterRegistrationHandle,
  DirectoryRegistrationHandle,
  LlmAdapter,
  LlmError,
  LlmErrorOptions,
  LlmRuntime,
  PreparedAdapterCall,
  PreparedLlmCall,
} from './rc/packages/llm/llm/src/index.ts'
import {
  assertUsableApiKey,
  BlockAssembler,
  callConfigEquals,
  isAgentLoopRequest,
  markAgentLoopRequest,
  normalizeApiKey,
  resolveRetryPolicy,
} from './rc/packages/llm/llm/src/index.ts'

export type CheckLlmIndexExports = {
  err: LlmError
  errOpts: LlmErrorOptions
  adapter: LlmAdapter
  runtime: LlmRuntime
  prepared: PreparedLlmCall
  preparedAdapter: PreparedAdapterCall
  adapterHandle: AdapterRegistrationHandle
  dirHandle: DirectoryRegistrationHandle
  assembler: BlockAssembler
}

export const _checkApiKey: typeof assertUsableApiKey = assertUsableApiKey
export const _checkNormalize: typeof normalizeApiKey = normalizeApiKey
export const _checkRetry: typeof resolveRetryPolicy = resolveRetryPolicy
export const _checkEq: typeof callConfigEquals = callConfigEquals
export const _checkIsLoop: typeof isAgentLoopRequest = isAgentLoopRequest
export const _checkMarkLoop: typeof markAgentLoopRequest = markAgentLoopRequest
